/**
 * Index of the first sorted entry that is not less than `value`, known to be
 * at `from` or later: looked for in steps that double, so near `from` it is
 * found at once.
 */
export function lowerBound(sorted: string[], value: string, from = 0): number {
  let low = from
  let high = from + 1
  while (high < sorted.length && (sorted[high] as string) < value) {
    low = high
    high += high - from
  }
  high = Math.min(high, sorted.length)
  while (low < high) {
    const mid = (low + high) >>> 1
    const entry = sorted[mid]
    if (entry !== undefined && entry < value) low = mid + 1
    else high = mid
  }
  return low
}
