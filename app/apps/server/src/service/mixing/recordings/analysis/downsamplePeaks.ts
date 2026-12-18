/** `peaks` in `bins` equal slices, each the loudest of the peaks it covers; as they are when they are no more. */
export function downsamplePeaks(peaks: number[], bins: number): number[] {
  if (peaks.length <= bins) return peaks
  return Array.from({ length: bins }, (_, i) => {
    const from = Math.floor((i * peaks.length) / bins)
    const to = Math.floor(((i + 1) * peaks.length) / bins)
    return Math.max(...peaks.slice(from, Math.max(from + 1, to)))
  })
}
