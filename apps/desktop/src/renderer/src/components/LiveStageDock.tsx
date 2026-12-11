import { useState, type CSSProperties } from 'react'
import {
  CircleArrowUp,
  Headphones,
  RadioTower,
  SlidersHorizontal,
  TriangleAlert,
  X
} from 'lucide-react'
import type { AudioEngine, OutputName, Route } from '../audio/engine'
import type { AudioConfig, Sound, StreamDeckStatus, UpdateStatus } from '../../../shared/types'
import { PAD_COLORS, padColor } from '../lib/colors'
import { formatDuration } from '../lib/format'
import { PLAY_MODES } from '../lib/modes'

type Props = {
  sounds: Sound[]
  visibleCount: number
  filtered: boolean
  audio: AudioConfig
  engine: AudioEngine
  streamDeck: StreamDeckStatus | null
  update: UpdateStatus | null
  onStopSound(id: string): void
  onVolume(name: OutputName, volume: number): void
  onToggleMute(name: OutputName): void
  onOpenAudio(): void
  onOpenUpdates(): void
}

type BusTileProps = {
  name: OutputName
  title: string
  route: Route
  outputsReady: boolean
  deviceLabel: string | undefined
  volume: number
  muted: boolean
  accentVar: string
  onVolume(volume: number): void
  onToggleMute(): void
  onOpenAudio(): void
}

function BusTile({
  name,
  title,
  route,
  outputsReady,
  deviceLabel,
  volume,
  muted: busMuted,
  accentVar,
  onVolume,
  onToggleMute,
  onOpenAudio
}: BusTileProps): React.JSX.Element {
  const [draggingValue, setDraggingValue] = useState<number | null>(null)
  const displayVolume = draggingValue ?? volume

  const missing = outputsReady && route.kind === 'missing'
  const off = route.kind === 'off'
  const unavailable = off || missing
  const muted = !unavailable && (busMuted || displayVolume === 0)
  const percent = Math.round(displayVolume * 100)
  const Icon = name === 'monitor' ? Headphones : RadioTower

  const toggleMute = (): void => {
    if (unavailable) {
      onOpenAudio()
      return
    }
    setDraggingValue(null)
    onToggleMute()
  }

  return (
    <div
      className="bus-tile"
      data-muted={muted}
      data-off={off}
      data-warning={missing}
      style={{ '--bus-accent': accentVar } as CSSProperties}
    >
      <div className="bus-tile-top">
        <span className="bus-tile-label">
          <Icon size={12} aria-hidden />
          <strong>{title}</strong>
        </span>
        <button
          className="bus-toggle"
          title={
            unavailable
              ? 'Open audio settings'
              : muted
                ? `Unmute ${title.toLowerCase()}`
                : `Mute ${title.toLowerCase()}`
          }
          onClick={toggleMute}
        >
          {missing ? '!' : off ? 'OFF' : muted ? 'MUTED' : 'ON'}
        </button>
      </div>

      <button
        className="bus-device"
        title={
          missing
            ? `${deviceLabel ?? 'Device'} is unplugged. Click to change output.`
            : `${deviceLabel ?? 'Off'} — click to change output`
        }
        onClick={onOpenAudio}
      >
        {missing && <TriangleAlert size={11} aria-hidden />}
        <span>{deviceLabel ?? 'Off'}</span>
      </button>

      <input
        type="range"
        className="bus-range"
        min={0}
        max={1}
        step={0.01}
        disabled={unavailable}
        value={displayVolume}
        aria-label={`${title} volume`}
        title="Double-click to reset to 100%"
        style={{ '--value': displayVolume } as CSSProperties}
        onChange={(e) => {
          const next = e.target.valueAsNumber
          setDraggingValue(next)
          onVolume(next)
        }}
        onPointerUp={() => setDraggingValue(null)}
        onBlur={() => setDraggingValue(null)}
        onDoubleClick={() => {
          setDraggingValue(null)
          onVolume(1)
        }}
      />

      <div className="bus-tile-foot">
        <span>{unavailable ? (missing ? 'UNPLUGGED' : 'DISABLED') : `${percent}%`}</span>
      </div>
    </div>
  )
}

export default function LiveStageDock({
  sounds,
  visibleCount,
  filtered,
  audio,
  engine,
  streamDeck,
  update,
  onStopSound,
  onVolume,
  onToggleMute,
  onOpenAudio,
  onOpenUpdates
}: Props): React.JSX.Element {
  const playingSounds = sounds.filter((s) => engine.isPlaying(s.id))
  const monitorRoute = engine.route('monitor')
  const broadcastRoute = engine.route('broadcast')
  const sdConnected = streamDeck?.state === 'listening' && streamDeck.clients > 0
  const sdUnavailable = streamDeck?.state === 'unavailable'
  const hasUpdate = update?.state === 'ready' || Boolean(update?.pluginUpdate)

  return (
    <aside className="stage-dock" aria-label="Live stage controls">
      <section className="bento-tile bento-live" aria-label="Now playing">
        <header className="bento-head">
          <span>NOW BLASTING</span>
          <span className="bento-badge" data-active={playingSounds.length > 0}>
            {playingSounds.length > 0 ? `${playingSounds.length} ACTIVE` : 'QUIET'}
          </span>
        </header>

        <div className="stack-list">
          {playingSounds.length > 0 ? (
            playingSounds.map((sound) => {
              const duration = engine.duration(sound.id)
              return (
                <div
                  key={sound.id}
                  className="stack-pill"
                  style={{ '--pad': PAD_COLORS[padColor(sound)] } as CSSProperties}
                >
                  <div className="stack-pill-info">
                    <strong title={sound.name}>{sound.name}</strong>
                    <span>
                      {PLAY_MODES[sound.mode].label.toUpperCase()}
                      {duration !== undefined ? ` · ${formatDuration(duration)}` : ''}
                    </span>
                  </div>
                  <button
                    className="stack-kill"
                    aria-label={`Stop ${sound.name}`}
                    title={`Stop ${sound.name}`}
                    onClick={() => onStopSound(sound.id)}
                  >
                    <X size={12} strokeWidth={3} aria-hidden />
                  </button>
                </div>
              )
            })
          ) : (
            <div className="stack-empty">
              No sounds playing.
              <br />
              Hit a pad to blast!
            </div>
          )}
        </div>
      </section>

      <section className="bento-tile" aria-label="Dual audio outputs">
        <header className="bento-head">
          <span>DUAL AUDIO BUS</span>
          <button className="bento-link" onClick={onOpenAudio} title="Configure output devices">
            <SlidersHorizontal size={11} aria-hidden />
            Devices
          </button>
        </header>

        <div className="bus-pair">
          <BusTile
            name="monitor"
            title="You hear"
            route={monitorRoute}
            outputsReady={engine.outputsReady}
            deviceLabel={audio.monitor?.label}
            volume={audio.monitorVolume}
            muted={audio.monitorMuted}
            accentVar="var(--cyan)"
            onVolume={(v) => onVolume('monitor', v)}
            onToggleMute={() => onToggleMute('monitor')}
            onOpenAudio={onOpenAudio}
          />
          <BusTile
            name="broadcast"
            title="Others"
            route={broadcastRoute}
            outputsReady={engine.outputsReady}
            deviceLabel={audio.broadcast?.label}
            volume={audio.broadcastVolume}
            muted={audio.broadcastMuted}
            accentVar="var(--coral)"
            onVolume={(v) => onVolume('broadcast', v)}
            onToggleMute={() => onToggleMute('broadcast')}
            onOpenAudio={onOpenAudio}
          />
        </div>
      </section>

      {streamDeck && (
        <section
          className="bento-tile sd-bento"
          data-connected={sdConnected}
          data-warning={sdUnavailable}
          aria-label="Stream Deck status"
          title={
            sdUnavailable
              ? `Stream Deck control is off: another program is using port ${streamDeck.port}. Quit it and restart fawtboard.`
              : sdConnected
                ? 'Stream Deck connected'
                : 'Stream Deck not connected'
          }
        >
          <div className="sd-meta">
            <strong>Stream Deck</strong>
            <span>
              {sdUnavailable
                ? `PORT ${streamDeck.port} IN USE`
                : sdConnected
                  ? `● LINKED · ${sounds.length} ${sounds.length === 1 ? 'PAD' : 'PADS'}`
                  : '○ NOT CONNECTED'}
            </span>
          </div>
          <div className="sd-mini-grid" aria-hidden>
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
        </section>
      )}

      <footer className="dock-footer">
        <span>
          {sounds.length} {sounds.length === 1 ? 'sound' : 'sounds'}
          {filtered && ` · ${visibleCount} shown`}
        </span>
        {hasUpdate && (
          <button
            className="dock-update"
            aria-label="Updates"
            title={
              update?.state === 'ready'
                ? `fawtboard ${update.available} is ready to install`
                : 'A Stream Deck plugin update is ready to install'
            }
            onClick={onOpenUpdates}
          >
            <CircleArrowUp size={13} aria-hidden />
            Update
          </button>
        )}
      </footer>
    </aside>
  )
}
