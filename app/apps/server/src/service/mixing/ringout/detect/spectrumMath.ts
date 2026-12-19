/** The middle value. */
export function medianOf(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? -Infinity
}

export function round(value: number, digits: number): number {
  const f = 10 ** digits
  return Math.round(value * f) / f
}

/** The level at a frequency: the loudest bin within a 24th of an octave, else the nearest (-Infinity off the grid). */
export function levelAt(hz: number[], db: number[], f: number): number {
  const top = hz[hz.length - 1] ?? 0
  if (f > top * 1.03 || f < (hz[0] ?? 0) / 1.03) return -Infinity
  let best = -Infinity
  let nearest = 0
  for (let j = 0; j < hz.length; j++) {
    const distance = Math.abs(Math.log2((hz[j] as number) / f))
    if (distance <= 1 / 24) best = Math.max(best, db[j] as number)
    if (distance < Math.abs(Math.log2((hz[nearest] as number) / f))) nearest = j
  }
  return best === -Infinity ? (db[nearest] as number) : best
}
