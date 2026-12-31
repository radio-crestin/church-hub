import { asHeld, type Fields, partsIn, partsOf, type Shape } from './shapes'

/** Holds nothing anyone wrote: a column's default, an empty list. */
function isEmpty(value: unknown): boolean {
  if (value === null || value === undefined) return true
  if (value === '' || value === 0 || value === false) return true
  if (Array.isArray(value)) return value.length === 0
  return typeof value === 'object' && Object.values(value).every(isEmpty)
}

/**
 * A row of this device without the fields in `unread` (named from
 * `path`, the row's kind: `song.otherVersions`) it has nothing in: the
 * version that wrote it didn't know them, so that says nothing about them,
 * and the church's stand (fillIn). `row` itself when it has none.
 */
export function withoutUnread(
  path: string,
  shape: Shape,
  row: Fields,
  unread: ReadonlySet<string>,
): Fields {
  if (unread.size === 0) return row
  let isSame = true
  const entries: [string, unknown][] = []
  for (const [name, value] of Object.entries(row)) {
    const at = `${path}.${name}`
    if (unread.has(at) && isEmpty(value)) {
      isSame = false
      continue
    }
    const field = Object.hasOwn(shape, name) ? partsOf(shape[name]) : null
    const parts = field && partsIn(field, value)
    if (!field || !parts) {
      entries.push([name, value])
      continue
    }
    const read = parts.map((part) =>
      withoutUnread(at, field.parts, part, unread),
    )
    const isUnchanged = read.every((part, index) => part === parts[index])
    if (!isUnchanged) isSame = false
    entries.push([name, isUnchanged ? value : asHeld(field, read)])
  }
  return isSame ? row : Object.fromEntries(entries)
}
