/**
 * The order of a presentation saved from a text that was opened before others
 * added to it: each entry `added` since goes after the one it follows now, or
 * the nearest before that which is still there; first when none is.
 */
export function placeAddedMeanwhile(
  saved: readonly number[],
  now: readonly number[],
  added: ReadonlySet<number>,
): number[] {
  const order = [...saved]
  for (const [at, id] of now.entries()) {
    if (!added.has(id)) continue
    const follows = now.slice(0, at).findLast((other) => order.includes(other))
    const place = follows === undefined ? 0 : order.indexOf(follows) + 1
    order.splice(place, 0, id)
  }
  return order
}
