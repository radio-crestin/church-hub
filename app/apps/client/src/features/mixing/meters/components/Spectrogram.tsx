import { useEffect, useRef } from 'react'

import { useMeterCanvas } from '../hooks/useMeterCanvas'
import { useMeterWatch } from '../hooks/useMeterWatch'
import { onRtaFrame } from '../service/meterStore'
import { levelRamp, RAMP_STEPS, type RampStop } from '../utils/levelRamp'
import { meterColors } from '../utils/meterColors'
import { frequencyAt, rtaBandAt } from '../utils/rtaScale'

interface SpectrogramProps {
  /** Under the EQ curve: a dimmed ramp, so the curve and its labels stay readable; the analyser's own: on to `fg` at the loudest. */
  variant: 'underlay' | 'analyser'
  /** Points the analyser at this strip while on screen, and draws only its frames (the EQ's own). */
  source?: string
  className?: string
  testId?: string
}

/** How far back it shows. */
export const SPECTROGRAM_SECONDS = 6
/** One row of the picture is this much time, whatever rate the frames come at. */
const ROW_MS = 50
const ROWS = (SPECTROGRAM_SECONDS * 1000) / ROW_MS
/** Frames further apart than this are not one stream (a hidden tab, a lost console): the picture starts again. */
const GAP_MS = 500
/** Between frames the picture glides down at most this many rows, then waits for the next frame. */
const GLIDE_ROWS = 4
/** The quietest level that shows, and the level at the ramp's top: even steps in dB between them. */
const FLOOR_DB = -80
const TOP_DB = -10

const RTA = ['rta'] as const

/** The picture so far, one device pixel per frequency step and one row per ROW_MS, newest at the top. */
interface Picture {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  key: string
  /** Each pixel column's place among the analyser's bands. */
  bands: Float32Array
  ramp: Uint8ClampedArray
  /** One row's pixels, reused for every row painted. */
  row: ImageData
}

/** One frame as a row of pixels: each column reads the bands around its frequency, then the ramp. */
function paintRow(picture: Picture, bins: number[], y: number): void {
  const { bands, ramp, row } = picture
  for (let x = 0; x < bands.length; x++) {
    const at = bands[x]!
    const low = Math.floor(at)
    const part = at - low
    const db = bins[low]! + ((bins[low + 1] ?? bins[low]!) - bins[low]!) * part
    const level = Math.min(
      1,
      Math.max(0, (db - FLOOR_DB) / (TOP_DB - FLOOR_DB)),
    )
    const step = Math.round(level * (RAMP_STEPS - 1)) * 3
    row.data.set(ramp.subarray(step, step + 3), x * 4)
    row.data[x * 4 + 3] = 255
  }
  picture.ctx.putImageData(row, 0, y)
}

/** The ramp's stops: most of it climbs to `meter` green, so quiet sound stays dark and the loud parts stand out. */
function rampStops(variant: SpectrogramProps['variant']): RampStop[] {
  const colors = meterColors()
  return variant === 'underlay'
    ? // Halfway to green at the loudest: the curve's labels keep their contrast over it.
      [
        [colors.field, 0],
        [colors.meter, 2],
      ]
    : [
        [colors.field, 0],
        [colors.meter, 0.8],
        [colors.fg, 1],
      ]
}

/**
 * The analyser over time, as a console's waterfall: frequency across on the
 * EQ curve's 20 Hz – 20 kHz axis, the newest frame at the top, scrolling down
 * a row every 50 ms of wall time, whatever rate the frames come at. Each
 * level is a step on a ramp from `bg-field` (silence) through `meter` green,
 * ordered by brightness, even in dB. Frames are painted as they arrive, at
 * the canvas's own pixel width, and the picture glides between them at the
 * display's frame rate in whole device pixels.
 */
export function Spectrogram({
  variant,
  source,
  className,
  testId,
}: SpectrogramProps) {
  useMeterWatch(RTA, source ?? null, source !== undefined)
  /** A frame per row, newest last. */
  const history = useRef<number[][]>([])
  /** Rows to move the picture down, and rows at its top to paint, at the next draw. */
  const shift = useRef(0)
  const paint = useRef(0)
  /** The time slot (in ROW_MS) of the newest row, and when its frame came (for the pause). */
  const lastSlot = useRef(0)
  const lastAt = useRef(0)
  const lastSource = useRef<string | null>(null)
  const picture = useRef<Picture | null>(null)

  useEffect(
    () =>
      onRtaFrame((frame) => {
        if (source !== undefined && frame.source !== source) return
        const now = performance.now()
        const slot = Math.floor(now / ROW_MS)
        const rows = slot - lastSlot.current
        // Another strip, or a pause: its past is not continuous with now.
        if (
          frame.source !== lastSource.current ||
          now - lastAt.current > GAP_MS
        ) {
          history.current = [frame.bins]
          shift.current = 0
          paint.current = 0
          if (picture.current) picture.current.key = ''
        } else if (rows === 0) {
          // Two frames in one row's time: the newer one stands.
          history.current[history.current.length - 1] = frame.bins
          paint.current = Math.max(paint.current, 1)
        } else {
          // Rows its frames skipped take this frame, so slow or bursty frames still keep time.
          for (let i = 0; i < rows; i++) history.current.push(frame.bins)
          history.current.splice(0, history.current.length - (ROWS + 1))
          shift.current += rows
          paint.current += rows
        }
        lastSource.current = frame.source
        lastSlot.current = slot
        lastAt.current = now
      }),
    [source],
  )

  const ref = useMeterCanvas((ctx, _width, _height, now) => {
    const width = ctx.canvas.width
    const height = ctx.canvas.height
    const stops = rampStops(variant)
    const count = history.current.at(-1)?.length ?? 0
    const key = `${width} ${count} ${stops.flat().join(' ')}`
    let shown = picture.current
    if (!shown || shown.key !== key) {
      const canvas = shown?.canvas ?? document.createElement('canvas')
      canvas.width = width
      canvas.height = ROWS + 1
      const bands = new Float32Array(width)
      for (let x = 0; x < width; x++) {
        bands[x] = rtaBandAt(frequencyAt((x + 0.5) / width), count)
      }
      const pictureCtx = canvas.getContext('2d')!
      shown = {
        canvas,
        ctx: pictureCtx,
        key,
        bands,
        ramp: levelRamp(stops),
        row: pictureCtx.createImageData(width, 1),
      }
      picture.current = shown
      // Repaint everything kept, at the new width or in the new theme.
      pictureCtx.clearRect(0, 0, width, ROWS + 1)
      shift.current = 0
      paint.current = history.current.length
    }
    const rows = Math.min(paint.current, ROWS + 1, history.current.length)
    if (count > 0) {
      // Older rows move down; the new ones go on top.
      if (shift.current > 0) shown.ctx.drawImage(shown.canvas, 0, shift.current)
      const kept = history.current
      for (let y = 0; y < rows; y++)
        paintRow(shown, kept[kept.length - 1 - y]!, y)
    }
    shift.current = 0
    paint.current = 0
    if (history.current.length === 0) return

    // In device pixels, each row at a whole pixel and nearest-neighbour: no blur, no shimmer.
    const row = height / ROWS
    // From the newest row's slot, not its frame's arrival: a frame early or late doesn't nudge the rows.
    const glide = Math.min(
      GLIDE_ROWS,
      Math.max(0, now / ROW_MS - lastSlot.current),
    )
    const top = Math.round(glide * row)
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.imageSmoothingEnabled = false
    // The newest row also covers the glide, so a frame shows the moment it arrives.
    let y = 0
    for (let index = 0; index <= ROWS && y < height; index++) {
      const next = Math.round(top + (index + 1) * row)
      ctx.drawImage(shown.canvas, 0, index, width, 1, 0, y, width, next - y)
      y = next
    }
    ctx.restore()
  })

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      data-testid={testId}
      className={`block ${className ?? ''}`}
    />
  )
}
