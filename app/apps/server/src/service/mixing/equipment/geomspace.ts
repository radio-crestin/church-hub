/** count frequencies evenly spaced on a log scale from start to stop, both included. */
export function geomspace(
  start: number,
  stop: number,
  count: number,
): number[] {
  const ratio = stop / start
  return Array.from({ length: count }, (_, i) =>
    i === 0
      ? start
      : i === count - 1
        ? stop
        : start * ratio ** (i / (count - 1)),
  )
}
