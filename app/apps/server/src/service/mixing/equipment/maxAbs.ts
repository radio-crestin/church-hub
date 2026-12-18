/** The largest magnitude among values (0 for none); safe for any count, unlike Math.max(...values). */
export function maxAbs(values: number[]): number {
  return values.reduce((max, value) => Math.max(max, Math.abs(value)), 0)
}
