import { useEffect, useRef } from 'react'

import { useMeterCanvas } from '../hooks/useMeterCanvas'
import { useMeterWatch } from '../hooks/useMeterWatch'
import { onRtaFrame } from '../service/meterStore'
import { levelRamp, RAMP_STEPS, type RampStop } from '../utils/levelRamp'
import { meterColors } from '../utils/meterColors'
import { frequencyAt, rtaBandAt } from '../utils/rtaScale'

interface SpectrogramProps {
  /** Under the EQ curve: up to `meter` green, so the curve stays the brightest line; the analyser's own: on to `fg` at the loudest. */
  variant: 'underlay' | 'analyser'
  /** Points the analyser at this strip while on screen, and draws only its frames (the EQ's own). */
  source?: string
  className?: string
  testId?: string
}

/** How far back it shows. */
export const SPECTROGRAM_SECONDS = 6
/** The console sends an analyser frame every 50 ms: one row of the picture each. */
const FRAME_MS = 50
const ROWS = (SPECTROGRAM_SECONDS * 1000) / FRAME_MS
/** The quietest level that shows, and the level at the ramp's top: even steps in dB between them. */
const FLOOR_DB = -80
const TOP_DB = -10

const RTA = ['rta'] as const

/** The picture so far, one device pixel per frequency step and one row per frame, newest at the top. */
interface Picture {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  key: string
  /** Each pixel column's place among the analyser's bands. */
  bands: Float32Array
  ramp: Uint8ClampedArray
}

/** One frame as a row of pixels: each column reads the bands around its frequency, then the ramp. */
function paintRow(picture: Picture, bins: number[], y: number): void {
  const { bands, ramp } = picture
  const row = picture.ctx.createImageData(bands.length, 1)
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

/**
 * The analyser over time, as a console's waterfall: frequency across on the
 * EQ curve's 20 Hz – 20 kHz axis, the newest frame at the top, scrolling down.
 * Each level is a step on a ramp from `bg-field` (silence) through `meter`
 * green, ordered by brightness, even in dB. Frames are painted as they
 * arrive, at the canvas's own pixel width, and the picture glides between
 * them at the display's frame rate.
 */
export function Spectrogram({
  variant,
  source,
  className,
  testId,
}: SpectrogramProps) {
  useMeterWatch(RTA, source ?? null, source !== undefined)
  const history = useRef<number[][]>([])
  const fresh = useRef(0)
  const lastAt = useRef(0)
  const lastSource = useRef<string | null>(null)
  const picture = useRef<Picture | null>(null)

  useEffect(
    () =>
      onRtaFrame((frame) => {
        if (source !== undefined && frame.source !== source) return
        // Another strip measured: its past is not this one's.
        if (frame.source !== lastSource.current) {
          history.current = []
          fresh.current = 0
          if (picture.current) picture.current.key = ''
        }
        lastSource.current = frame.source
        history.current.push(frame.bins)
        if (history.current.length > ROWS + 1) history.current.shift()
        fresh.current++
        lastAt.current = performance.now()
      }),
    [source],
  )

  const ref = useMeterCanvas((ctx, width, height, now) => {
    const pixels = ctx.canvas.width
    const colors = meterColors()
    // Most of the ramp climbs to `meter` green, so quiet sound stays dark and the loud parts stand out; the analyser's own then lightens to `fg`.
    const stops: RampStop[] =
      variant === 'underlay'
        ? [
            [colors.field, 0],
            [colors.meter, 1],
          ]
        : [
            [colors.field, 0],
            [colors.meter, 0.8],
            [colors.fg, 1],
          ]
    const count = history.current.at(-1)?.length ?? 0
    const key = `${pixels} ${count} ${stops.flat().join(' ')}`
    let shown = picture.current
    if (!shown || shown.key !== key) {
      const canvas = shown?.canvas ?? document.createElement('canvas')
      canvas.width = pixels
      canvas.height = ROWS + 1
      const bands = new Float32Array(pixels)
      for (let x = 0; x < pixels; x++) {
        bands[x] = rtaBandAt(frequencyAt((x + 0.5) / pixels), count)
      }
      shown = {
        canvas,
        ctx: canvas.getContext('2d')!,
        key,
        bands,
        ramp: levelRamp(stops),
      }
      picture.current = shown
      // Repaint everything kept, at the new width or in the new theme.
      fresh.current = history.current.length
      shown.ctx.clearRect(0, 0, pixels, ROWS + 1)
    }
    const added = Math.min(fresh.current, ROWS + 1)
    if (added > 0 && count > 0) {
      // Older rows move down one per new frame; the new ones go on top.
      shown.ctx.drawImage(shown.canvas, 0, added)
      const kept = history.current
      for (let y = 0; y < added; y++)
        paintRow(shown, kept[kept.length - 1 - y]!, y)
    }
    fresh.current = 0
    if (history.current.length === 0) return
    // Between frames the picture glides down; the newest row stretches over the gap, so it shows the moment it arrives.
    const row = height / ROWS
    const glide = Math.min(1, (now - lastAt.current) / FRAME_MS) * row
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(shown.canvas, 0, 0, pixels, 1, 0, 0, width, row + glide)
    ctx.drawImage(
      shown.canvas,
      0,
      1,
      pixels,
      ROWS,
      0,
      row + glide,
      width,
      ROWS * row,
    )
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
