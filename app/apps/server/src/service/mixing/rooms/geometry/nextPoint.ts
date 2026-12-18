/** The corner after corner i, wrapping round to the first. */
export function nextPoint<T>(points: T[], i: number): T {
  return points[(i + 1) % points.length]!
}
