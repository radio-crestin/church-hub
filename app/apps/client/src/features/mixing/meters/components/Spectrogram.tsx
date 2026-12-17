import { useEffect, useRef } from 'react'

import { useMeterCanvas } from '../hooks/useMeterCanvas'
import { onRtaFrame } from '../service/meterStore'
import { colorRgb } from '../utils/colorRgb'
import { meterColors } from '../utils/meterColors'
import {
  frequencyPosition,
  rtaFrequencies,
  rtaPosition,
} from '../utils/rtaScale'

interface SpectrogramProps {
  className?: string
  testId?: string
}

/** How far back it shows: the console sends 20 analyser frames a second. */
export const SPECTROGRAM_SECONDS = 16
/** How many analyser frames it keeps, one column each. */
const COLUMNS = SPECTROGRAM_SECONDS * 20
/** Rows of the picture: the bands spread over the 20 Hz – 20 kHz axis. */
const ROWS = 128

/** Paints the kept columns, oldest on the left, from `field` (silence) to `fg` (full scale). */
function paint(
  image: ImageData,
  columns: number[][],
  field: string,
  full: string,
): void {
  const [fr, fgr, fb] = colorRgb(field)
  const [tr, tg, tb] = colorRgb(full)
  const offset = COLUMNS - columns.length
  const pixels = image.data
  for (let x = 0; x < COLUMNS; x++) {
    const column = columns[x - offset]
    for (let row = 0; row < ROWS; row++) {
      const part = column ? column[row]! ** 1.4 : 0
      const at = ((ROWS - 1 - row) * COLUMNS + x) * 4
      pixels[at] = fr + (tr - fr) * part
      pixels[at + 1] = fgr + (tg - fgr) * part
      pixels[at + 2] = fb + (tb - fb) * part
      pixels[at + 3] = 255
    }
  }
}

/**
 * The analyser over time, the newest on the right, in a one-hue ramp from
 * `bg-field` (silence) to `meter` green (full scale), ordered by brightness:
 * no rainbow. Each frame
 * that arrives adds a column; the canvas draws them at the display's rate.
 */
export function Spectrogram({ className, testId }: SpectrogramProps) {
  const history = useRef<number[][]>([])
  const dirty = useRef(true)
  const lastSource = useRef<string | null>(null)
  const paintedWith = useRef('')

  useEffect(
    () =>
      onRtaFrame(({ bins, source }) => {
        // Another strip measured: its past is not this one's.
        if (source !== lastSource.current) history.current = []
        lastSource.current = source
        const frequencies = rtaFrequencies(bins.length)
        const column = new Array<number>(ROWS).fill(0)
        frequencies.forEach((f, i) => {
          const row = Math.min(
            ROWS - 1,
            Math.floor(frequencyPosition(f) * ROWS),
          )
          column[row] = Math.max(column[row]!, rtaPosition(bins[i]!))
        })
        // Rows no band lands on take the band below them, so the picture has no gaps.
        for (let row = 1; row < ROWS; row++) {
          if (column[row] === 0) column[row] = column[row - 1]!
        }
        history.current.push(column)
        if (history.current.length > COLUMNS) history.current.shift()
        dirty.current = true
      }),
    [],
  )

  const picture = useRef<{
    canvas: HTMLCanvasElement
    image: ImageData
  } | null>(null)
  const ref = useMeterCanvas((ctx, width, height) => {
    if (!picture.current) {
      const canvas = document.createElement('canvas')
      canvas.width = COLUMNS
      canvas.height = ROWS
      const image = canvas.getContext('2d')!.createImageData(COLUMNS, ROWS)
      picture.current = { canvas, image }
    }
    const { canvas, image } = picture.current
    const colors = meterColors()
    const theme = `${colors.field}${colors.meter}`
    if (dirty.current || paintedWith.current !== theme) {
      paint(image, history.current, colors.field, colors.meter)
      canvas.getContext('2d')!.putImageData(image, 0, 0)
      dirty.current = false
      paintedWith.current = theme
    }
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(canvas, 0, 0, width, height)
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
