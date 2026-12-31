import { KNOWN_FIELDS } from './knownNames'
import type { Fields } from './shapes'
import type { SyncEntityType } from '../../../db/schema/sync'
import type { LibraryAggregate } from '../types'

/** Whether the row, or a part of it, is there without the field at `path`. */
function leavesOutAt(row: unknown, path: string[]): boolean {
  if (Array.isArray(row)) return row.some((part) => leavesOutAt(part, path))
  const [name, ...inner] = path
  if (name === undefined || typeof row !== 'object' || row === null) {
    return false
  }
  const value = Object.hasOwn(row, name) ? (row as Fields)[name] : undefined
  if (value === undefined) return inner.length === 0
  return leavesOutAt(value, inner)
}

/**
 * The later fields the row leaves out, its parts' too: an older version,
 * which doesn't know them, wrote it.
 */
export const leftOutNames = (
  type: SyncEntityType,
  row: LibraryAggregate,
): string[] =>
  KNOWN_FIELDS.filter(
    ({ name, isLater }) =>
      isLater &&
      name.startsWith(`${type}.`) &&
      leavesOutAt(row, name.split('.').slice(1)),
  ).map(({ name }) => name)
