/** Fields given replace, null removes, undefined keeps; empty strings and lists count as removed. */
export function mergeFields<T extends object>(
  base: T,
  patch: { [K in keyof T]?: T[K] | null },
): T {
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) }
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue
    if (
      value === null ||
      value === '' ||
      (Array.isArray(value) && value.length === 0)
    )
      delete out[key]
    else out[key] = Array.isArray(value) ? [...new Set(value)] : value
  }
  return out as T
}
