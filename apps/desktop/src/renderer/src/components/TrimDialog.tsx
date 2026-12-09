import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Expand, LoaderCircle, Play, Square, TriangleAlert, X, ZoomIn, ZoomOut } from 'lucide-react'
import { errorMessage, type AudioEngine } from '../audio/engine'
import type { Sound } from '../../../shared/types'
import { PAD_COLORS, padColor } from '../lib/colors'
import { formatTimestamp, parseTimestamp } from '../lib/format'
import { encodeWav } from '../lib/wav'
import Modal from './Modal'

type Props = {
  sound: Sound
  engine: AudioEngine
  /** e.g. "2 of 5" while working through a batch of added sounds; omitted for one sound. */
  progress?: string
  /** Shows "Skip all" when set. */
  onSkipAll?(): void
  /** Fires however the dialog closes except Skip all. */
  onDone(): void
}

type Handle = 'start' | 'end'

/** The part of the sound the waveform shows: where it starts and how long it is, in seconds. */
type View = { from: number; span: number }

/** Samples per block in the loudness summary that zoomed-out views are drawn from. */
const BLOCK = 256
/** Seconds within which a handle counts as sitting at the very start or end. */
const EDGE = 0.0005
/** How far a handle moves per pixel while Shift is held, relative to a normal drag. */
const FINE_DRAG = 0.1
/** The shortest stretch of sound the waveform zooms in to, in seconds. */
const MIN_SPAN = 0.05
/** How much one press of a zoom button zooms. */
const ZOOM_STEP = 2
/** Zoom per pixel of wheel travel. Trackpad pinches arrive as Ctrl+wheel with far smaller deltas. */
const WHEEL_ZOOM = 0.003
const PINCH_ZOOM = 0.01
/** How close to the waveform's edge, as a share of its width, a moved handle pans the view. */
const FOLLOW_MARGIN = 0.02

/**
 * A handle being dragged. Each pointer move shifts it by the travel since `x` (client px), scaled
 * down while Shift is held, from `t`, its unclamped time at `x`, so grabbing never makes it jump.
 */
type Drag = { handle: Handle; x: number; t: number }

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(Math.max(n, lo), hi)
}

/** Loudest sample of every BLOCK samples across all channels, 0–1. */
function computeBlocks(buffer: AudioBuffer): Float32Array {
  const blocks = new Float32Array(Math.ceil(buffer.length / BLOCK))
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c)
    for (let i = 0; i < data.length; i++) {
      const b = Math.floor(i / BLOCK)
      const v = Math.abs(data[i])
      if (v > blocks[b]) blocks[b] = v
    }
  }
  return blocks
}

/** Paints the loudest sample under each pixel column of `from`–`to` (seconds) in the canvas's color. */
function drawWave(
  el: HTMLCanvasElement,
  buffer: AudioBuffer,
  blocks: Float32Array,
  from: number,
  to: number
): void {
  const ratio = window.devicePixelRatio
  el.width = Math.round(el.clientWidth * ratio)
  el.height = Math.round(el.clientHeight * ratio)
  const g = el.getContext('2d')
  if (!g) return
  g.fillStyle = getComputedStyle(el).color
  const rate = buffer.sampleRate
  const perPixel = ((to - from) * rate) / el.width
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) =>
    buffer.getChannelData(c)
  )
  for (let x = 0; x < el.width; x++) {
    const first = Math.floor(from * rate + x * perPixel)
    const last = Math.max(first + 1, Math.floor(from * rate + (x + 1) * perPixel))
    let peak = 0
    if (perPixel >= BLOCK) {
      // Zoomed out, the blocks under a column are close enough and far cheaper than its samples.
      const end = Math.min(Math.ceil(last / BLOCK), blocks.length)
      for (let b = Math.floor(first / BLOCK); b < end; b++) peak = Math.max(peak, blocks[b])
    } else {
      for (const data of channels) {
        const end = Math.min(last, data.length)
        for (let i = first; i < end; i++) peak = Math.max(peak, Math.abs(data[i]))
      }
    }
    const h = Math.max(1, peak * el.height)
    g.fillRect(x, (el.height - h) / 2, 1, h)
  }
}

/** A view `span` seconds long starting at `from`, slid back inside the sound if it runs past an end. */
function placeView(from: number, span: number, duration: number): View {
  return { from: clamp(from, 0, duration - span), span }
}

/** `view` scaled by `factor` (below 1 zooms in) around `t`, which keeps its place on screen. */
function zoomView(view: View, t: number, factor: number, duration: number): View {
  const span = clamp(view.span * factor, Math.min(MIN_SPAN, duration), duration)
  return placeView(t - ((t - view.from) / view.span) * span, span, duration)
}

/** `view` panned just far enough that `t` sits clear of its edges. */
function followView(view: View, t: number, duration: number): View {
  const { from, span } = view
  const margin = span * FOLLOW_MARGIN
  if (t < from + margin) return placeView(t - margin, span, duration)
  if (t > from + span - margin) return placeView(t + margin - span, span, duration)
  return view
}

/** A start or end time the user can type; applied on Enter or blur, nudged with Up/Down. */
function TimeField({
  label,
  value,
  onChange
}: {
  label: string
  value: number
  onChange(t: number): void
}): React.JSX.Element {
  // What the user is typing; null while not editing, so the field follows the handles.
  const [text, setText] = useState<string | null>(null)
  const apply = (): void => {
    const t = text === null ? null : parseTimestamp(text)
    if (t !== null) onChange(t)
    setText(null)
  }
  return (
    <input
      type="text"
      className="input trim-time"
      aria-label={label}
      title="m:ss.cc or seconds; Up/Down nudge by 0.01 s (Shift: 0.1 s)"
      spellCheck={false}
      value={text ?? formatTimestamp(value)}
      onChange={(e) => setText(e.target.value)}
      onBlur={apply}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          apply()
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault()
          setText(null)
          onChange(value + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 0.1 : 0.01))
        }
      }}
    />
  )
}

/** Picks the kept part of a sound. Saving writes a trimmed copy; the original file is never changed. */
export default function TrimDialog({
  sound,
  engine,
  progress,
  onSkipAll,
  onDone
}: Props): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null)
  const wave = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const overviewCanvas = useRef<HTMLCanvasElement>(null)
  const skipAll = useRef(false)
  const drag = useRef<Drag | null>(null)
  /** While the overview is dragged: how far into the view, in seconds, the pointer holds it. */
  const pan = useRef<number | null>(null)
  /** The handle the zoom buttons zoom around: the last one moved or focused. */
  const anchor = useRef<Handle | null>(null)
  const stopPreviewRef = useRef<(() => void) | null>(null)
  const api = window.fawtboard

  const [source, setSource] = useState<{ buffer: AudioBuffer; path: string } | null>(null)
  const [originalGone, setOriginalGone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [range, setRange] = useState({ start: 0, end: 0 })
  const [view, setView] = useState<View>({ from: 0, span: 0 })
  const [previewing, setPreviewing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const duration = source?.buffer.duration ?? 0
  const min = Math.min(0.05, duration)
  const { start, end } = range
  const { span } = view
  const zoomed = span < duration
  /** Where `t` sits across the waveform, as a CSS length. */
  const x = (t: number): string => `${((t - view.from) / span) * 100}%`

  useEffect(() => {
    let disposed = false
    void (async () => {
      try {
        const { bytes, path, range: saved } = await api.readTrimSource(sound.id)
        const buffer = await engine.decode(bytes)
        if (disposed) return
        const length = buffer.duration
        const savedEnd = Math.min(saved?.end ?? length, length)
        setSource({ buffer, path })
        setView({ from: 0, span: length })
        setRange({
          start: clamp(saved?.start ?? 0, 0, savedEnd - Math.min(0.05, length)),
          end: savedEnd
        })
        setOriginalGone(!!sound.trim && saved === null)
      } catch (err) {
        if (!disposed) setError(errorMessage(err))
      }
    })()
    return () => {
      disposed = true
    }
    // Loaded once per dialog: App keys it by sound id, and a save closes it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(
    () => () => {
      const stop = stopPreviewRef.current
      stopPreviewRef.current = null
      stop?.()
    },
    []
  )

  const blocks = useMemo(() => (source ? computeBlocks(source.buffer) : null), [source])

  useEffect(() => {
    const el = canvas.current
    if (!el || !source || !blocks) return
    const observer = new ResizeObserver(() =>
      drawWave(el, source.buffer, blocks, view.from, view.from + view.span)
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [source, blocks, view])

  useEffect(() => {
    const el = overviewCanvas.current
    if (!el || !source || !blocks) return
    const observer = new ResizeObserver(() =>
      drawWave(el, source.buffer, blocks, 0, source.buffer.duration)
    )
    observer.observe(el)
    return () => observer.disconnect()
    // The overview only exists while zoomed in.
  }, [source, blocks, zoomed])

  useEffect(() => {
    const el = wave.current
    if (!el || !duration) return
    // Wheel up zooms in around the pointer; sideways or with Shift it pans. Added by hand because
    // React's wheel listeners are passive, so they can't stop the dialog scrolling instead.
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        const px = e.deltaX || e.deltaY
        setView((v) => placeView(v.from + (px / rect.width) * v.span, v.span, duration))
      } else {
        const at = clamp((e.clientX - rect.left) / rect.width, 0, 1)
        const factor = Math.exp(e.deltaY * (e.ctrlKey ? PINCH_ZOOM : WHEEL_ZOOM))
        setView((v) => zoomView(v, v.from + at * v.span, factor, duration))
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [duration])

  const stopPreview = (): void => {
    const stop = stopPreviewRef.current
    stopPreviewRef.current = null
    stop?.()
    setPreviewing(false)
  }

  const startPreview = (): void => {
    if (!source) return
    stopPreview()
    const stop = engine.preview(source.buffer, start, end, sound.volume, () => {
      if (stopPreviewRef.current !== stop) return
      stopPreviewRef.current = null
      setPreviewing(false)
    })
    stopPreviewRef.current = stop
    setPreviewing(true)
  }

  /** Moves a handle, panning the view to keep it in sight. */
  const move = (handle: Handle, t: number): void => {
    stopPreview()
    const next = handle === 'start' ? clamp(t, 0, end - min) : clamp(t, start + min, duration)
    anchor.current = handle
    setRange((r) => ({ ...r, [handle]: next }))
    setView((v) => followView(v, next, duration))
  }

  const timeAt = (clientX: number): number => {
    const rect = wave.current!.getBoundingClientRect()
    return view.from + clamp((clientX - rect.left) / rect.width, 0, 1) * span
  }

  /** Zooms around the anchor handle while it's in view, so it stays put; otherwise the middle. */
  const zoomBy = (factor: number): void => {
    const t = anchor.current === 'start' ? start : anchor.current === 'end' ? end : null
    setView((v) =>
      zoomView(
        v,
        t !== null && t >= v.from && t <= v.from + v.span ? t : v.from + v.span / 2,
        factor,
        duration
      )
    )
  }

  const save = async (): Promise<void> => {
    if (!source) return
    stopPreview()
    const full = start <= EDGE && end >= duration - EDGE
    if (full && !sound.trim) {
      dialog.current?.close()
      return
    }
    setSaving(true)
    setSaveError(null)
    try {
      await api.saveTrim(
        sound.id,
        { source: source.path, start, end },
        full ? null : encodeWav(source.buffer, start, end)
      )
      dialog.current?.close()
    } catch (err) {
      setSaveError(`Couldn’t save the trimmed copy: ${errorMessage(err)}`)
      setSaving(false)
    }
  }

  const handle = (which: Handle): React.JSX.Element => {
    const value = which === 'start' ? start : end
    return (
      <div
        className="trim-handle"
        data-handle={which}
        role="slider"
        tabIndex={0}
        aria-label={which === 'start' ? 'Start' : 'End'}
        aria-valuemin={0}
        aria-valuemax={duration}
        aria-valuenow={value}
        aria-valuetext={formatTimestamp(value)}
        style={{ left: x(value) }}
        onFocus={() => {
          anchor.current = which
        }}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 0.1 : 0.01
          const next =
            e.key === 'ArrowLeft'
              ? value - step
              : e.key === 'ArrowRight'
                ? value + step
                : e.key === 'Home'
                  ? 0
                  : e.key === 'End'
                    ? duration
                    : null
          if (next === null) return
          e.preventDefault()
          move(which, next)
        }}
      />
    )
  }

  return (
    <Modal
      dialogRef={dialog}
      className="editor trimmer"
      labelledBy="trim-title"
      style={{ '--pad': PAD_COLORS[padColor(sound)] } as CSSProperties}
      onClose={() => (skipAll.current ? onSkipAll?.() : onDone())}
    >
      <div className="editor-body">
        <header className="editor-head">
          <span className="editor-swatch" aria-hidden />
          <h2 id="trim-title">Trim “{sound.name}”</h2>
          {progress && <span className="field-hint">{progress}</span>}
          <button className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}>
            <X size={16} aria-hidden />
          </button>
        </header>

        {error ? (
          <div className="callout" role="alert">
            <TriangleAlert size={16} aria-hidden />
            <div>
              <strong>This sound can’t be trimmed.</strong>
              <p>{error}</p>
            </div>
          </div>
        ) : (
          <div className="field">
            <div
              ref={wave}
              className="trim-wave"
              onPointerDown={(e) => {
                if (!source || e.button !== 0) return
                const grip = e.target instanceof HTMLElement ? e.target.dataset.handle : undefined
                let which: Handle
                let t: number
                if (grip === 'start' || grip === 'end') {
                  // Picked up where it is: the pointer is rarely exactly on its line.
                  which = grip
                  t = grip === 'start' ? start : end
                } else {
                  t = timeAt(e.clientX)
                  const toStart = Math.abs(t - start)
                  const toEnd = Math.abs(t - end)
                  which =
                    toStart < toEnd
                      ? 'start'
                      : toEnd < toStart
                        ? 'end'
                        : t < start
                          ? 'start'
                          : 'end'
                  move(which, t)
                }
                // The moved handle takes focus so the arrow keys fine-tune it next. preventDefault
                // keeps the press from moving focus elsewhere afterwards.
                e.preventDefault()
                e.currentTarget
                  .querySelector<HTMLElement>(`[data-handle="${which}"]`)
                  ?.focus({ preventScroll: true })
                e.currentTarget.setPointerCapture(e.pointerId)
                drag.current = { handle: which, x: e.clientX, t }
              }}
              onPointerMove={(e) => {
                const d = drag.current
                if (!d) return
                const width = e.currentTarget.getBoundingClientRect().width
                const t = d.t + ((e.clientX - d.x) / width) * span * (e.shiftKey ? FINE_DRAG : 1)
                drag.current = { ...d, x: e.clientX, t }
                move(d.handle, t)
              }}
              onPointerUp={() => {
                drag.current = null
              }}
              onPointerCancel={() => {
                drag.current = null
              }}
            >
              {source ? (
                <>
                  <canvas ref={canvas} aria-hidden />
                  <div
                    className="trim-shade"
                    style={{ left: 0, width: x(clamp(start, view.from, view.from + span)) }}
                  />
                  <div
                    className="trim-shade"
                    style={{ left: x(clamp(end, view.from, view.from + span)), right: 0 }}
                  />
                  {handle('start')}
                  {handle('end')}
                </>
              ) : (
                <div className="trim-loading">
                  <LoaderCircle size={14} className="spin" aria-hidden /> Loading…
                </div>
              )}
            </div>
            {source && (
              <div className="trim-zoom">
                {zoomed ? (
                  // The whole sound, with a window over the part shown above. Drag the window to
                  // pan; pressing elsewhere centers it there first.
                  <div
                    className="trim-overview"
                    aria-hidden
                    onPointerDown={(e) => {
                      if (e.button !== 0) return
                      const rect = e.currentTarget.getBoundingClientRect()
                      const t = ((e.clientX - rect.left) / rect.width) * duration
                      const grab =
                        t >= view.from && t <= view.from + span ? t - view.from : span / 2
                      setView(placeView(t - grab, span, duration))
                      e.currentTarget.setPointerCapture(e.pointerId)
                      pan.current = grab
                    }}
                    onPointerMove={(e) => {
                      const grab = pan.current
                      if (grab === null) return
                      const rect = e.currentTarget.getBoundingClientRect()
                      const t = ((e.clientX - rect.left) / rect.width) * duration
                      setView((v) => placeView(t - grab, v.span, duration))
                    }}
                    onPointerUp={() => {
                      pan.current = null
                    }}
                    onPointerCancel={() => {
                      pan.current = null
                    }}
                  >
                    <canvas ref={overviewCanvas} />
                    <div
                      className="trim-shade"
                      style={{ left: 0, width: `${(start / duration) * 100}%` }}
                    />
                    <div
                      className="trim-shade"
                      style={{ left: `${(end / duration) * 100}%`, right: 0 }}
                    />
                    <div
                      className="trim-window"
                      style={{
                        left: `${(view.from / duration) * 100}%`,
                        width: `${(span / duration) * 100}%`
                      }}
                    />
                  </div>
                ) : (
                  <span className="field-hint">Scroll over the waveform to zoom in.</span>
                )}
                <button
                  className="icon-btn"
                  aria-label="Zoom out"
                  title="Zoom out"
                  disabled={!zoomed}
                  onClick={() => zoomBy(ZOOM_STEP)}
                >
                  <ZoomOut size={16} aria-hidden />
                </button>
                <button
                  className="icon-btn"
                  aria-label="Zoom in"
                  title="Zoom in"
                  disabled={span <= Math.min(MIN_SPAN, duration)}
                  onClick={() => zoomBy(1 / ZOOM_STEP)}
                >
                  <ZoomIn size={16} aria-hidden />
                </button>
                <button
                  className="icon-btn"
                  aria-label="Show the whole sound"
                  title="Show the whole sound"
                  disabled={!zoomed}
                  onClick={() => setView({ from: 0, span: duration })}
                >
                  <Expand size={16} aria-hidden />
                </button>
              </div>
            )}
            {source && (
              <div className="field-row">
                <TimeField label="Start time" value={start} onChange={(t) => move('start', t)} />
                <span aria-hidden>–</span>
                <TimeField label="End time" value={end} onChange={(t) => move('end', t)} />
                <span className="trim-readout">{formatTimestamp(end - start)} kept</span>
                <button
                  className="btn btn-small"
                  onClick={() => (previewing ? stopPreview() : startPreview())}
                >
                  {previewing ? <Square size={12} aria-hidden /> : <Play size={12} aria-hidden />}
                  {previewing ? 'Stop' : 'Preview'}
                </button>
              </div>
            )}
            {source && (
              <p className="field-hint">
                Hold Shift while dragging for fine control. Arrow keys nudge the last moved handle
                by 0.01&nbsp;s (Shift: 0.1&nbsp;s).
              </p>
            )}
            {originalGone && sound.trim && (
              <p className="field-hint">
                The original file ({sound.trim.source}) is gone, so this trims the current copy.
              </p>
            )}
            {saveError && (
              <p className="field-error" role="alert">
                {saveError}
              </p>
            )}
          </div>
        )}

        <footer className="editor-foot">
          {onSkipAll && (
            <button
              className="btn"
              onClick={() => {
                skipAll.current = true
                dialog.current?.close()
              }}
            >
              Skip all
            </button>
          )}
          <div className="trim-actions">
            <button className="btn" onClick={() => dialog.current?.close()}>
              {sound.trim ? 'Cancel' : 'Keep full length'}
            </button>
            <button
              className="btn btn-primary"
              disabled={!source || saving}
              onClick={() => void save()}
            >
              Save
            </button>
          </div>
        </footer>
      </div>
    </Modal>
  )
}
