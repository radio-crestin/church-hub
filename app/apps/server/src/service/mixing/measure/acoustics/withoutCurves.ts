/** Above this many numbers an array is a curve: left out of a tool's answer. */
const CURVE_LENGTH = 64

/** `value` with every long numeric array (a response curve) replaced by a note of its length, for an agent to read. */
export function withoutCurves(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.length > CURVE_LENGTH && typeof value[0] === 'number'
      ? `[${value.length} values in results.json]`
      : value.map(withoutCurves)
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, v]) => [key, withoutCurves(v)]),
    )
  }
  return value
}
