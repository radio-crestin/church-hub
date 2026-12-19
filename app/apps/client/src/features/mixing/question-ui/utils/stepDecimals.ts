/** How many decimals a step has (0.25 → 2), to round a value to it. */
export function stepDecimals(step: number): number {
  const [, decimals = ''] = String(step).split('.')
  return decimals.length
}
