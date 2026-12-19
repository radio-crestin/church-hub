/** How many decimals a step has (0.25 → 2, 1e-7 → 7), to round a value to it. */
export function stepDecimals(step: number): number {
  const [mantissa = '', exponent = '0'] = String(step).split('e')
  const [, decimals = ''] = mantissa.split('.')
  return Math.max(0, decimals.length - Number(exponent))
}
