/** The object without its undefined fields, and without its null ones (null clears a field). */
export function stripUndefined<T extends object>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== undefined && v !== null),
  ) as T
}
