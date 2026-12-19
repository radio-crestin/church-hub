/** Least-squares slope of level over time, dB per second (0 for a single point). */
export function growthDbPerS(points: { atMs: number; db: number }[]): number {
  if (points.length < 2) return 0
  const n = points.length
  const meanT = points.reduce((s, p) => s + p.atMs, 0) / n
  const meanDb = points.reduce((s, p) => s + p.db, 0) / n
  let num = 0
  let den = 0
  for (const p of points) {
    num += (p.atMs - meanT) * (p.db - meanDb)
    den += (p.atMs - meanT) ** 2
  }
  return den === 0 ? 0 : (num / den) * 1000
}
