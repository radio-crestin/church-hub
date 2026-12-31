import { asHeld, type Fields, partsIn, partsOf, type Shape } from './shapes'

/** Holds nothing anyone wrote: no text, 0, an empty list. */
function isEmpty(value: unknown): boolean {
  if (value === null || value === undefined) return true
  if (value === '' || value === 0 || value === false) return true
  if (Array.isArray(value)) return value.length === 0
  return typeof value === 'object' && Object.values(value).every(isEmpty)
}

/** The later fields whose column starts with something else than nothing. */
const COLUMN_DEFAULTS: Readonly<Record<string, unknown>> = {
  'schedule.playback.autoplayByText': 1,
}

/** The field at `path` as a version that doesn't know it leaves its column. */
const isAsUnread = (path: string, value: unknown): boolean =>
  Object.hasOwn(COLUMN_DEFAULTS, path)
    ? value === COLUMN_DEFAULTS[path]
    : isEmpty(value)

/** Whether the row, or a part of it, has the field at `path`, empty too. */
export function isThereAt(row: unknown, path: string[]): boolean {
  if (Array.isArray(row)) return row.some((part) => isThereAt(part, path))
  const [name, ...inner] = path
  if (name === undefined) return true
  if (typeof row !== 'object' || row === null) return false
  return Object.hasOwn(row, name) && isThereAt((row as Fields)[name], inner)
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
    const field = Object.hasOwn(shape, name) ? partsOf(shape[name]) : null
    const parts = field && partsIn(field, value)
    if (!field || !parts || parts.length === 0) {
      if (unread.has(at) && isAsUnread(at, value)) isSame = false
      else entries.push([name, value])
      continue
    }
    const read = parts.map((part) =>
      withoutUnread(at, field.parts, part, unread),
    )
    const isUnchanged = read.every((part, index) => part === parts[index])
    if (!isUnchanged) isSame = false
    // One object with nothing left in it says nothing either.
    const isGone =
      !field.list &&
      unread.has(at) &&
      read.every((part) => Object.keys(part).length === 0)
    if (!isGone) entries.push([name, isUnchanged ? value : asHeld(field, read)])
  }
  return isSame ? row : Object.fromEntries(entries)
}
