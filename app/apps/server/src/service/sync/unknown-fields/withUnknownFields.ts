import { filledFrom } from './standingRow'
import { listUnknownFields } from './unknownFieldsStore'
import { LIBRARY_COLLECTIONS } from '../libraryCollections'
import { dirtyKey } from '../mergeLibraries'
import type { LibraryAggregate, LibraryFile } from '../types'

/**
 * The library read here (whole, or its rows named by `only`), each row with
 * what is kept beside it that this version doesn't know (keepUnknownFields).
 */
export function withUnknownFields(
  library: LibraryFile,
  only?: ReadonlySet<string>,
): LibraryFile {
  const kept = listUnknownFields(only)
  if (kept.size === 0) return library
  const filled = { ...library }
  for (const { entityType, key } of LIBRARY_COLLECTIONS) {
    filled[key] = (library[key] as LibraryAggregate[]).map((row) => {
      const unknown = kept.get(dirtyKey(entityType, row.uuid))
      return unknown ? filledFrom(entityType, row, unknown) : row
    }) as never
  }
  return filled
}
