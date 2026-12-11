import { useEffect, useEffectEvent, useRef, type CSSProperties } from 'react'
import { Ellipsis, LoaderCircle, Square, TriangleAlert } from 'lucide-react'
import type { SoundState } from '../audio/engine'
import type { Sound } from '../../../shared/types'
import { PAD_COLORS, padColor } from '../lib/colors'
import { formatDuration } from '../lib/format'
import { soundImageUrl } from '../lib/keyImage'
import { PLAY_MODES } from '../lib/modes'

type Props = {
  sound: Sound
  state: SoundState
  error: string | undefined
  playing: boolean
  /** Changes on every (re)start so the progress bar restarts with the sound. */
  playCount: number
  duration: number | undefined
  /** False while the board is filtered: a partial list has no meaningful order to change. */
  reorderable: boolean
  dragging: boolean
  /** Just added: flashes once so it stands out on a full board. */
  recent: boolean
  onPlay(): void
  onRelease(): void
  onStop(): void
  onEdit(): void
  onMove(delta: -1 | 1): void
  onDragStart(): void
  onDragOver(): void
}

export default function SoundPad(props: Props): React.JSX.Element {
  const { sound, state, error, playing, duration } = props
  const ModeIcon = PLAY_MODES[sound.mode].icon
  const modeLabel = PLAY_MODES[sound.mode].label.toUpperCase()
  const holdMode = sound.mode === 'hold' && state === 'ready'
  const heldRef = useRef(false)
  const releaseHold = (): void => {
    if (!heldRef.current) return
    heldRef.current = false
    props.onRelease()
  }
  const onWindowRelease = useEffectEvent(() => releaseHold())

  useEffect(() => {
    const end = (): void => onWindowRelease()
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    return () => {
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      onWindowRelease()
    }
  }, [])

  return (
    <div
      className="pad"
      data-sound-id={sound.id}
      data-state={state}
      data-playing={playing}
      data-dragging={props.dragging}
      data-recent={props.recent}
      data-art={sound.image !== undefined}
      style={{ '--pad': PAD_COLORS[padColor(sound)] } as CSSProperties}
      draggable={props.reorderable}
      onDragStart={(e) => {
        releaseHold()
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('application/x-fawtboard-sound', sound.id)
        props.onDragStart()
      }}
      onDragOver={props.onDragOver}
      onContextMenu={(e) => {
        e.preventDefault()
        props.onEdit()
      }}
    >
      <button
        className="pad-trigger"
        title={error ?? sound.name}
        // A broken pad can't play, so pressing it goes straight to where it can be fixed.
        onClick={state === 'error' ? props.onEdit : holdMode ? undefined : props.onPlay}
        onPointerDown={(e) => {
          if (!holdMode || e.button !== 0) return
          heldRef.current = true
          props.onPlay()
        }}
        onBlur={releaseHold}
        onKeyDown={(e) => {
          if (holdMode && (e.key === ' ' || e.key === 'Enter')) {
            e.preventDefault()
            if (!e.repeat && !heldRef.current) {
              heldRef.current = true
              props.onPlay()
            }
            return
          }
          if (!props.reorderable || !e.altKey) return
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
          e.preventDefault()
          props.onMove(e.key === 'ArrowLeft' ? -1 : 1)
        }}
        onKeyUp={(e) => {
          if (holdMode && (e.key === ' ' || e.key === 'Enter')) releaseHold()
        }}
      >
        {sound.image && (
          <span
            className="pad-art"
            style={{ backgroundImage: `url("${soundImageUrl(sound.image)}")` }}
          />
        )}

        <span className="pad-top">
          <span className="pad-mode-pill">
            {state === 'error' ? (
              <>
                <TriangleAlert size={11} aria-hidden /> ERROR
              </>
            ) : state === 'loading' || duration === undefined ? (
              <>
                <LoaderCircle size={11} className="spin" aria-hidden /> LOAD
              </>
            ) : (
              <>
                <ModeIcon size={11} aria-hidden />
                {modeLabel}
              </>
            )}
          </span>
          {state === 'ready' && duration !== undefined && (
            <span className="pad-dur">{formatDuration(duration)}</span>
          )}
        </span>

        <span className="pad-name">{sound.name}</span>

        <span className="pad-meta">
          {state === 'error' ? (
            <>Can’t play</>
          ) : state === 'loading' || duration === undefined ? (
            <>Loading…</>
          ) : playing ? (
            <>
              <span className="equalizer" aria-label="Playing">
                <i />
                <i />
                <i />
              </span>
              LIVE
            </>
          ) : (
            <>READY</>
          )}
        </span>

        {playing && duration !== undefined && (
          <span
            key={props.playCount}
            className="pad-progress"
            style={{ animationDuration: `${duration}s` }}
          />
        )}
      </button>

      <div className="pad-actions">
        {playing && (
          <button
            className="pad-action pad-stop"
            aria-label={`Stop ${sound.name}`}
            title="Stop"
            onClick={props.onStop}
          >
            <Square size={11} fill="currentColor" aria-hidden />
          </button>
        )}
        <button
          className="pad-action pad-edit"
          aria-label={`Edit ${sound.name}`}
          title="Edit (right-click)"
          onClick={props.onEdit}
        >
          <Ellipsis size={15} aria-hidden />
        </button>
      </div>
    </div>
  )
}
