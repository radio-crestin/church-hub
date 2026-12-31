/**
 * A row, or a part of it, at `path` (`schedule.items`) without the fields
 * `names` has by their path (`schedule.items.note`), its parts' too.
 */
export function withoutNamed(
  path: string,
  value: unknown,
  names: ReadonlySet<string>,
): unknown {
  if (Array.isArray(value)) {
    return value.map((part) => withoutNamed(path, part, names))
  }
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(
    Object.entries(value)
      .filter(([name]) => !names.has(`${path}.${name}`))
      .map(([name, held]) => [
        name,
        withoutNamed(`${path}.${name}`, held, names),
      ]),
  )
}
