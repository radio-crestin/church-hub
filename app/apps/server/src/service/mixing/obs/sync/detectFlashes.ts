export interface FlashDetection {
  /** Seconds, on the same clock as the frame times. */
  onsets: number[]
  /** Lit minus dark brightness of the watched area (0-255). */
  contrast: number
  /** Share of the picture that flashes. */
  flashArea: number
}

const MIN_GAP_S = 0.3
/** A flash must stand clearly above the camera's own noise and small movements. */
const MIN_CONTRAST = 12

function percentile(sorted: ArrayLike<number>, p: number): number {
  const at = Math.min(
    sorted.length - 1,
    Math.max(0, Math.floor(sorted.length * p)),
  )
  return sorted[at] ?? 0
}

/**
 * When each flash starts in one camera's picture. The screen may fill only
 * a corner of the shot, so it watches the cells whose brightness swings the
 * most, and takes the moment they cross halfway between dark and lit
 * (between two frames).
 *
 * @param frameTimes seconds, one per frame, ascending
 * @param frames brightness per cell of the picture (0-255), one array per frame
 */
export function detectFlashes(
  frameTimes: number[],
  frames: Float32Array[],
): FlashDetection {
  const first = frames[0]
  if (!first || frames.length < 3)
    return { onsets: [], contrast: 0, flashArea: 0 }
  const cells = first.length
  const ranges = new Float64Array(cells)
  for (let c = 0; c < cells; c++) {
    const values = frames.map((frame) => frame[c] ?? 0).sort((a, b) => a - b)
    ranges[c] = percentile(values, 0.99) - percentile(values, 0.02)
  }
  const widest = Math.max(...ranges)
  const watched = [...ranges.keys()].filter(
    (c) => (ranges[c] ?? 0) >= widest * 0.6,
  )
  const series = frames.map(
    (frame) =>
      watched.reduce((sum, c) => sum + (frame[c] ?? 0), 0) / watched.length,
  )

  const sorted = [...series].sort((a, b) => a - b)
  const dark = percentile(sorted, 0.3)
  const lit = percentile(sorted, 0.995)
  const contrast = lit - dark
  const flashArea = watched.length / cells
  if (contrast < MIN_CONTRAST) return { onsets: [], contrast, flashArea }

  const half = dark + contrast / 2
  const onsets: number[] = []
  for (let i = 1; i < series.length; i++) {
    const before = series[i - 1] ?? 0
    const now = series[i] ?? 0
    if (before >= half || now < half) continue
    const fraction = (half - before) / (now - before)
    const from = frameTimes[i - 1] ?? 0
    const onset = from + fraction * ((frameTimes[i] ?? from) - from)
    const last = onsets[onsets.length - 1]
    if (last === undefined || onset - last >= MIN_GAP_S) onsets.push(onset)
  }
  return { onsets, contrast, flashArea }
}
