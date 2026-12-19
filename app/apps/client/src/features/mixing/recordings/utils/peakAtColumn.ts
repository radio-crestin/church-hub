/**
 * The peak a waveform column `x` of `width` shows: the loudest of the peaks
 * it covers when there are more peaks than columns, the one it falls in when
 * fewer, so the same peaks draw at any width.
 */
export function peakAtColumn(peaks: number[], x: number, width: number) {
  const from = Math.floor((x / width) * peaks.length)
  const to = Math.max(from + 1, Math.floor(((x + 1) / width) * peaks.length))
  let peak = 0
  for (let i = from; i < to; i++) peak = Math.max(peak, peaks[i] ?? 0)
  return peak
}
