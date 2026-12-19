/**
 * Splits `budget` between rows in the proportions of `wanted`, but never gives
 * a row less than its minimum: a row that would fall short gets exactly its
 * minimum, and the others share what is left, still in their proportions.
 * When the minimums alone exceed the budget, they are scaled down to fit it.
 */
export function shareWithMinimums(
  wanted: Record<string, number>,
  minimums: Record<string, number>,
  budget: number,
): Record<string, number> {
  const ids = Object.keys(wanted)
  const minimumTotal = ids.reduce((sum, id) => sum + (minimums[id] ?? 0), 0)
  const scale = minimumTotal > budget ? budget / minimumTotal : 1
  const floor = (id: string) => (minimums[id] ?? 0) * scale

  const atFloor = new Set<string>()
  for (;;) {
    const free = ids.filter((id) => !atFloor.has(id))
    const left = budget - [...atFloor].reduce((sum, id) => sum + floor(id), 0)
    const wantedTotal = free.reduce((sum, id) => sum + wanted[id], 0)
    const share = (id: string) =>
      wantedTotal > 0 ? (left * wanted[id]) / wantedTotal : left / free.length
    const short = free.filter((id) => share(id) < floor(id))
    if (short.length === 0) {
      return Object.fromEntries(
        ids.map((id) => [id, atFloor.has(id) ? floor(id) : share(id)]),
      )
    }
    for (const id of short) atFloor.add(id)
  }
}
