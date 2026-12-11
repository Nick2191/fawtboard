import { WebSocket, WebSocketServer } from 'ws'
import type {
  AppToPlugin,
  AudioState,
  BusName,
  PluginToApp,
  SoundSummary
} from '@fawtboard/protocol'
import type { Library, StreamDeckStatus } from '../shared/types'
import type { LibraryStore } from './library'

// The Stream Deck plugin dials this port. FAWTBOARD_PORT lets a development copy run beside an
// installed one; the plugin itself always uses the default.
const FAWTBOARD_PORT = Number(process.env['FAWTBOARD_PORT']) || 39217

function isBusName(value: unknown): value is BusName {
  return value === 'monitor' || value === 'broadcast'
}

function summarize(library: Library): SoundSummary[] {
  return library.sounds.map(({ id, name, image }) => ({
    id,
    name,
    ...(image ? { imageId: image } : {})
  }))
}

function summarizeAudio(library: Library): AudioState {
  const { monitor, broadcast, monitorVolume, broadcastVolume, monitorMuted, broadcastMuted } =
    library.audio
  return {
    monitor: {
      volume: monitorVolume,
      muted: monitorMuted,
      enabled: monitor !== null,
      label: monitor?.label ?? 'Off'
    },
    broadcast: {
      volume: broadcastVolume,
      muted: broadcastMuted,
      enabled: broadcast !== null,
      label: broadcast?.label ?? 'Off'
    }
  }
}

function send(ws: WebSocket, msg: AppToPlugin): void {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg))
}

function broadcast(wss: WebSocketServer, payload: string): void {
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) client.send(payload)
  }
}

type Handlers = {
  /** Resolves false when the sound is gone or can't be played. */
  play(soundId: string): Promise<boolean>
  release(soundId: string): void
  /** Resolves false when no sounds are ready to play. */
  playRandom(): Promise<boolean>
  stopAll(): void
  /** A sound's image as a PNG data URL, or null when it has none. */
  readImage(soundId: string): Promise<string | null>
  onStatus(status: StreamDeckStatus): void
  /** A plugin connected; `version` is null for plugins built before they sent one. */
  onPluginVersion(version: string | null): void
}

export type WsServerHandle = {
  status(): StreamDeckStatus
  setPlaying(playingIds: string[]): void
}

/** Starts the plugin-facing server and returns controls for status and live playback state. */
export function startWsServer(store: LibraryStore, handlers: Handlers): WsServerHandle {
  // Browsers always send an Origin header; the Stream Deck plugin (Node) does not.
  // Rejecting any Origin keeps web pages from triggering sounds.
  const wss = new WebSocketServer({
    host: '127.0.0.1',
    port: FAWTBOARD_PORT,
    verifyClient: (info) => !info.origin
  })

  let state: StreamDeckStatus['state'] = 'starting'
  let currentPlayingIds: string[] = []
  const status = (): StreamDeckStatus => ({
    state,
    clients: wss.clients.size,
    port: FAWTBOARD_PORT
  })
  const report = (): void => handlers.onStatus(status())

  wss.on('listening', () => {
    state = 'listening'
    report()
  })

  wss.on('error', (err: NodeJS.ErrnoException) => {
    console.error('WebSocket server error:', err)
    if (err.code === 'EADDRINUSE') {
      state = 'unavailable'
      report()
    }
  })

  wss.on('connection', (ws, req) => {
    report()
    // The plugin dials `/?version=<its manifest Version>`; see @fawtboard/protocol.
    handlers.onPluginVersion(new URL(req.url ?? '/', 'ws://localhost').searchParams.get('version'))
    // Sync live playback and audio bus state immediately so keys and dials update on connect.
    send(ws, { type: 'playbackChanged', playingIds: currentPlayingIds })
    send(ws, { type: 'audioChanged', audio: summarizeAudio(store.get()) })
    ws.on('close', report)
    ws.on('message', (data) => {
      let msg: PluginToApp
      try {
        msg = JSON.parse(String(data)) as PluginToApp
      } catch {
        return
      }
      switch (msg?.type) {
        case 'listSounds':
          send(ws, { type: 'sounds', requestId: msg.requestId, sounds: summarize(store.get()) })
          break
        case 'play': {
          const { soundId, requestId } = msg
          if (typeof soundId !== 'string') break
          void handlers.play(soundId).then((ok) => {
            if (typeof requestId === 'string') send(ws, { type: 'playResult', requestId, ok })
          })
          break
        }
        case 'release': {
          if (typeof msg.soundId === 'string') handlers.release(msg.soundId)
          break
        }
        case 'playRandom': {
          const { requestId } = msg
          void handlers.playRandom().then((ok) => {
            if (typeof requestId === 'string') send(ws, { type: 'playResult', requestId, ok })
          })
          break
        }
        case 'stopAll':
          handlers.stopAll()
          break
        case 'getImage': {
          const { soundId, requestId } = msg
          if (typeof soundId !== 'string' || typeof requestId !== 'string') break
          void handlers
            .readImage(soundId)
            .then((image) => send(ws, { type: 'image', requestId, image }))
          break
        }
        case 'toggleMute':
          if (isBusName(msg.bus)) store.toggleMute(msg.bus)
          break
        case 'adjustVolume':
          if (isBusName(msg.bus) && typeof msg.delta === 'number' && Number.isFinite(msg.delta)) {
            store.adjustVolume(msg.bus, msg.delta)
          }
          break
        case 'setVolume':
          if (isBusName(msg.bus) && typeof msg.volume === 'number' && Number.isFinite(msg.volume)) {
            store.setVolume(msg.bus, msg.volume)
          }
          break
      }
    })
  })

  // Most library changes leave one of these payloads untouched, so dedupe each separately.
  let lastSoundsPayload = ''
  let lastAudioPayload = ''
  store.on('changed', (library) => {
    const soundsPayload = JSON.stringify({
      type: 'soundsChanged',
      sounds: summarize(library)
    } satisfies AppToPlugin)
    if (soundsPayload !== lastSoundsPayload) {
      lastSoundsPayload = soundsPayload
      broadcast(wss, soundsPayload)
    }

    const audioPayload = JSON.stringify({
      type: 'audioChanged',
      audio: summarizeAudio(library)
    } satisfies AppToPlugin)
    if (audioPayload !== lastAudioPayload) {
      lastAudioPayload = audioPayload
      broadcast(wss, audioPayload)
    }
  })

  let lastPlaybackPayload = ''
  const setPlaying = (playingIds: string[]): void => {
    currentPlayingIds = playingIds
    const payload = JSON.stringify({
      type: 'playbackChanged',
      playingIds
    } satisfies AppToPlugin)
    if (payload === lastPlaybackPayload) return
    lastPlaybackPayload = payload
    broadcast(wss, payload)
  }

  return { status, setPlaying }
}
