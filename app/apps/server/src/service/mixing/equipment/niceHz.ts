/** A frequency to two significant figures (5747 → 5700), as people say them. */
export function niceHz(hz: number): number {
  const scale = 10 ** (Math.floor(Math.log10(hz)) - 1)
  return Math.round(hz / scale) * scale
}
