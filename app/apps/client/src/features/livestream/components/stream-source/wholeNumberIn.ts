/** A typed whole number within [min, max], else null. */
export function wholeNumberIn(
  text: string,
  min: number,
  max: number,
): number | null {
  const value = Number(text.trim())
  return Number.isInteger(value) && value >= min && value <= max ? value : null
}
