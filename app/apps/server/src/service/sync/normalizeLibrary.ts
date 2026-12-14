import { collectionOf, LIBRARY_COLLECTIONS } from './libraryCollections'
import type { LibraryAggregate, LibraryFile, LibraryTombstone } from './types'
import { withDefaults } from './withDefaults'
import { createLogger } from '../../utils/logger'

const logger = createLogger('sync')

const hasUuid = (item: unknown): item is LibraryAggregate =>
  typeof item === 'object' &&
  item !== null &&
  typeof (item as { uuid?: unknown }).uuid === 'string' &&
  (item as { uuid: string }).uuid !== ''

/**
 * A library read from another device (the church's bucket, the Drive
 * file), its records' missing fields defaulted (withDefaults) and those
 * with no identity left out, logged: what the merge and the apply then
 * read is whole.
 */
export function normalizeLibrary(library: LibraryFile): LibraryFile {
  const normalized = { ...library }
  for (const { key, entityType } of LIBRARY_COLLECTIONS) {
    const collection: unknown = collectionOf(library, key)
    const items = Array.isArray(collection) ? collection : []
    const kept = items.filter(hasUuid)
    if (kept.length < items.length) {
      logger.warning(
        `${items.length - kept.length} ${entityType} record(s) without a uuid left out`,
      )
    }
    normalized[key] = kept.map((item) =>
      withDefaults(entityType, item),
    ) as never
  }
  const tombstones: unknown = library.tombstones
  normalized.tombstones = (Array.isArray(tombstones) ? tombstones : []).filter(
    hasUuid,
  ) as unknown as LibraryTombstone[]
  return normalized
}
