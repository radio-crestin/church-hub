/** A value as text, its objects' keys in order; missing reads as null. */
export const valueKey = (value: unknown): string =>
  JSON.stringify(value ?? null, (_, part) =>
    part && typeof part === 'object' && !Array.isArray(part)
      ? Object.fromEntries(
          Object.entries(part)
            .filter(([, held]) => held !== undefined && held !== null)
            .sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : part,
  )

/** Whether two values of a synced row say the same, however they were written. */
export const sameValue = (a: unknown, b: unknown): boolean =>
  valueKey(a) === valueKey(b)
