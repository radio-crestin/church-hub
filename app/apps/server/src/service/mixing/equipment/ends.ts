/** The first and the last of some numbers (0 for none): a curve's frequency range. */
export function ends(values: number[]): [number, number] {
  return [values[0] ?? 0, values[values.length - 1] ?? 0]
}
