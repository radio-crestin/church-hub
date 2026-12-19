/** How far apart two points are across the floor, `distanceCm` apart with one `riseCm` higher. */
export function horizontalDistanceCm(
  distanceCm: number,
  riseCm: number,
): number {
  return Math.sqrt(Math.max(distanceCm ** 2 - riseCm ** 2, 0))
}
