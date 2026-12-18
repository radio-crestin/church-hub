/** A number to so many decimals (1 by default). */
export function round(value: number, digits = 1): number {
  return Number(value.toFixed(digits))
}
