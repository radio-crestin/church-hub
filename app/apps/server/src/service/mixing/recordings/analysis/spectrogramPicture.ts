import { trackSpectrogram } from './trackSpectrogram'
import type { SpectrogramPicture } from './types'
import { renderGreyMap } from '../../meters/spectrogram/renderGreyMap'

const CELL_WIDTH = 5
const CELL_HEIGHT = 6

/** A track's spectrogram as a greyscale PNG (white is loud, black silence; the highest band on top). */
export function spectrogramPicture(
  path: string,
  fromMs: number,
  toMs?: number,
): SpectrogramPicture {
  const { frequencies, samples, durationMs } = trackSpectrogram(
    path,
    fromMs,
    toMs,
  )
  const columns = samples.map((s) => [...s.bins].reverse())
  const { png, width, height } = renderGreyMap(columns, CELL_WIDTH, CELL_HEIGHT)
  return {
    png,
    width,
    height,
    rows: [...frequencies].reverse(),
    columns: columns.length,
    durationMs,
  }
}
