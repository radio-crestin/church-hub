const NEIGHBOUR_OCTAVES = 1 / 3
/** Bins this close to the peak belong to it, not to its neighbourhood. */
const SKIRT_OCTAVES = 1 / 12

/** Mean power of the bins within a third of an octave either side of bin `i`, leaving out the peak's own skirt. */
export function neighbourhoodDb(hz: number[], db: number[], i: number): number {
  const here = hz[i] as number
  // On a coarse grid (the RTA's 1/10 octave) a peak between two bins lights both: skip the next bin too.
  const skirt = Math.max(
    SKIRT_OCTAVES,
    1.5 * Math.log2((hz[i + 1] ?? here * 1.07) / here),
  )
  let sum = 0
  let n = 0
  for (let j = 0; j < hz.length; j++) {
    const distance = Math.abs(Math.log2((hz[j] as number) / here))
    if (distance <= skirt || distance > NEIGHBOUR_OCTAVES) continue
    sum += 10 ** ((db[j] as number) / 10)
    n++
  }
  // A grid too coarse for a neighbourhood (a few octave bands): compare with the next bins.
  if (n === 0) return Math.max(db[i - 1] ?? -Infinity, db[i + 1] ?? -Infinity)
  return 10 * Math.log10(sum / n)
}
