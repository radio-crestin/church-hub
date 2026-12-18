/** The DCAs a bitmask (or a list) puts a strip in. */
export function dcaList(value: unknown): number[] {
  if (Array.isArray(value)) return value.filter((n) => typeof n === 'number')
  const mask = typeof value === 'number' ? value : 0
  return Array.from({ length: 8 }, (_, i) => i + 1).filter(
    (n) => (mask >> (n - 1)) & 1,
  )
}
