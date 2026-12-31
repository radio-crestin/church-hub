import type { Fields } from './shapes'
import { filledFrom, writtenPart } from './standingRow'
import { listUnknownFields } from './unknownFieldsStore'
import { applyRemoteChanges } from '../applyRemoteChanges'
import { getLatestPendingSeq } from '../getLatestPendingSeq'
import { LIBRARY_COLLECTIONS } from '../libraryCollections'
import { dirtyKey } from '../mergeLibraries'
import { serializeLibrary } from '../serializeLibrary'
import type { ApplyOp, LibraryAggregate } from '../types'

/**
 * After an update: the fields an older version of the app kept beside its
 * rows without knowing them, and this one knows (`unread`), are written in
 * the rows, before any of those rows is sent without them.
 */
export async function takeUpKnownFields(
  unread: ReadonlySet<string>,
): Promise<void> {
  const kept = listUnknownFields()
  if (kept.size === 0) return
  const since = getLatestPendingSeq()
  const library = await serializeLibrary(
    '',
    '',
    new Set(),
    new Set(kept.keys()),
  )
  const ops = LIBRARY_COLLECTIONS.flatMap(({ entityType, key, titleOf }) =>
    (library[key] as LibraryAggregate[]).map((row): ApplyOp => {
      const fields = kept.get(dirtyKey(entityType, row.uuid)) ?? {}
      const written = writtenPart(entityType, row, unread)
      return {
        entityType,
        op: 'upsert',
        uuid: row.uuid,
        data: filledFrom(
          entityType,
          filledFrom(entityType, written, fields),
          row as unknown as Fields,
        ),
        changeKind: 'updated',
        title: titleOf(row),
        silent: true,
        isLocalRow: true,
      }
    }),
  )
  await applyRemoteChanges(ops, { since, deleted: library.tombstones })
}
