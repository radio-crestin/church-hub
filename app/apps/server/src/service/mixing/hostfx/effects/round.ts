/** A number to `digits` decimals, for what agents and pages read. */
export function round(value: number, digits = 2): number {
  return Math.round(value * 10 ** digits) / 10 ** digits
}
