import { TOMBSTONE_RETENTION_DAYS } from './constants'
import { joinEdits } from './join-edits/joinEdits'
import { valueKey } from './join-edits/sameValue'
import {
  collectionOf,
  emptyLibrary,
  LIBRARY_COLLECTIONS,
} from './libraryCollections'
import { requireKnownFormat } from './syncFormat'
import type {
  ApplyOp,
  LibraryAggregate,
  LibraryFile,
  LibraryTombstone,
  MergeResult,
} from './types'
import {
  asShared,
  churchRowStands,
  holdsMore,
  knownPart,
  LATER_FIELDS,
  rowHereStands,
  writtenPart,
} from './unknown-fields/standingRow'

/** Per-device usage fields that should never surface a "new version" badge. */
const USAGE_FIELDS = new Set([
  'updatedAt',
  'createdAt',
  'presentationCount',
  'lastPresentedAt',
  'lastManualEdit',
  'modifiedByDevice',
])

function contentKey(item: LibraryAggregate): string {
  return valueKey(
    Object.fromEntries(
      Object.entries(item).filter(
        ([key, value]) =>
          !USAGE_FIELDS.has(key) && !(key === 'otherVersions' && !value.length),
      ),
    ),
  )
}

export function dirtyKey(entityType: string, uuid: string): string {
  return `${entityType}:${uuid}`
}

/** What tells an edit made on both sides from one made on one. */
export interface BothSides {
  /** How each song and program edited here was before (join-edits, cloud sync). */
  bases: ReadonlyMap<string, LibraryAggregate>
  /** The rows deleted here that another device changed since (cloud sync). */
  editedRemotely: ReadonlySet<string>
  /** What the version that last read the church didn't know (unknown-fields). */
  unread: ReadonlySet<string>
  /**
   * What this device's row holds and an older version's edit left out goes
   * back to the church. Off for a device whose user may not write it.
   */
  restores: boolean
}

const NOTHING_KNOWN: BothSides = {
  bases: new Map(),
  editedRemotely: new Set(),
  unread: new Set(),
  restores: true,
}

/** What the remote file holds that this version doesn't know: kept in it. */
function unknownIn(remote: LibraryFile | null): Partial<LibraryFile> {
  const known: ReadonlySet<string> = new Set(Object.keys(emptyLibrary()))
  return Object.fromEntries(
    Object.entries(remote ?? {}).filter(([key]) => !known.has(key)),
  )
}

/**
 * Merges the local library snapshot with the remote shared file.
 *
 * Pure function. Per aggregate (matched by uuid) the newer `updatedAt` wins
 * (last-writer-wins); deletions are represented by tombstones and compete on
 * their `deletedAt` timestamp. Produces the merged file to upload plus the
 * list of remote-driven changes to apply locally. `dirtyKeys` (unsynced local
 * edits, from sync_pending) only affects reporting: a remote win over a dirty
 * local row is flagged as a `conflict` instead of a plain `updated`.
 *
 * A song or program edited on both sides since `bases` (how each row edited
 * here was before) keeps the edits of both (join-edits), and one edited on
 * one side and deleted on the other stays.
 *
 * What only another version of the app knows, or an older one left out, is
 * never lost to either side's row (unknown-fields).
 */
export function mergeLibraries(
  local: LibraryFile,
  remote: LibraryFile | null,
  dirtyKeys: Set<string>,
  nowSeconds: number,
  sides: Partial<BothSides> = {},
): MergeResult {
  if (remote) requireKnownFormat(remote.schemaVersion)
  const { bases, editedRemotely, unread, restores } = {
    ...NOTHING_KNOWN,
    ...sides,
  }

  const merged: LibraryFile = {
    ...unknownIn(remote),
    ...emptyLibrary(local.updatedByDevice),
  }
  const applyOps: ApplyOp[] = []
  const deleteOps: ApplyOp[] = []
  const tombstoneCutoff = nowSeconds - TOMBSTONE_RETENTION_DAYS * 24 * 3600

  const localTombs = new Map<string, LibraryTombstone>()
  for (const tomb of local.tombstones) {
    localTombs.set(dirtyKey(tomb.entityType, tomb.uuid), tomb)
  }
  const remoteTombs = new Map<string, LibraryTombstone>()
  for (const tomb of remote?.tombstones ?? []) {
    remoteTombs.set(dirtyKey(tomb.entityType, tomb.uuid), tomb)
  }
  const isKnown = new Set<string>(
    LIBRARY_COLLECTIONS.map(({ entityType }) => entityType),
  )
  // A deletion of a kind this version doesn't know is the newer ones'.
  const mergedTombs = new Map(
    [...remoteTombs].filter(([, tomb]) => !isKnown.has(tomb.entityType)),
  )

  for (const collection of LIBRARY_COLLECTIONS) {
    const localItems = new Map(
      collectionOf(local, collection.key).map((item) => [item.uuid, item]),
    )
    const remoteItems = new Map(
      (remote ? collectionOf(remote, collection.key) : []).map((item) => [
        item.uuid,
        item,
      ]),
    )

    const uuids = new Set<string>([...localItems.keys(), ...remoteItems.keys()])
    for (const [, tomb] of [...localTombs, ...remoteTombs]) {
      if (tomb.entityType === collection.entityType) uuids.add(tomb.uuid)
    }

    for (const uuid of uuids) {
      const key = dirtyKey(collection.entityType, uuid)
      const localItem = localItems.get(uuid)
      const remoteItem = remoteItems.get(uuid)
      const localTomb = localTombs.get(key)
      const remoteTomb = remoteTombs.get(key)

      // Effective state on each side: a live row beats an older tombstone.
      // Ties favor the live row (never destroy data on equal timestamps).
      const localRow =
        localItem && (!localTomb || localItem.updatedAt >= localTomb.deletedAt)
          ? localItem
          : undefined
      const localDeadAt = localRow ? null : (localTomb?.deletedAt ?? null)
      const remoteRow =
        remoteItem &&
        (!remoteTomb || remoteItem.updatedAt >= remoteTomb.deletedAt)
          ? remoteItem
          : undefined
      const remoteDeadAt = remoteRow ? null : (remoteTomb?.deletedAt ?? null)

      const type = collection.entityType
      const isDirty = dirtyKeys.has(key)
      const base = isDirty ? bases.get(key) : undefined
      // The same edit on both sides, as every edit gets a later time: what
      // is empty here only, some version of the app skipped once.
      const isSameEdit =
        !isDirty && localRow?.updatedAt === remoteRow?.updatedAt
      // What the version that wrote it here knew and wrote of it.
      const written =
        localRow &&
        writtenPart(type, localRow, isSameEdit ? LATER_FIELDS : unread, base)
      const isRestored =
        restores &&
        written !== undefined &&
        remoteRow !== undefined &&
        holdsMore(type, written, remoteRow)
      /** Newer than both rows, so every device takes what comes back. */
      const restoredAt =
        1 + Math.max(localRow?.updatedAt ?? 0, remoteRow?.updatedAt ?? 0)
      const joined =
        base && written && remoteRow
          ? joinEdits(
              type,
              knownPart(type, base),
              knownPart(type, written),
              knownPart(type, remoteRow),
            )
          : null
      if (joined && localRow && remoteRow) {
        const both = rowHereStands(type, joined.value, remoteRow, localRow)
        // Nothing here the remote row lacks: it is taken as any other.
        const same = contentKey(both) === contentKey(remoteRow)
        const row = same ? remoteRow : both
        merged[collection.key].push(row as never)
        applyOps.push({
          entityType: collection.entityType,
          op: 'upsert',
          uuid,
          data: row,
          changeKind: joined.conflict ? 'two_versions' : 'updated',
          title: collection.titleOf(row),
          sourceDevice: remoteRow.modifiedByDevice ?? null,
          silent: same,
          joinedOn: same ? undefined : remoteRow,
        })
      } else if (localRow && written && remoteRow) {
        if (remoteRow.updatedAt > localRow.updatedAt) {
          const filled = churchRowStands(type, remoteRow, written)
          const row = isRestored ? { ...filled, updatedAt: restoredAt } : filled
          merged[collection.key].push(row as never)
          const silent = contentKey(row) === contentKey(localRow)
          applyOps.push({
            entityType: collection.entityType,
            op: 'upsert',
            uuid,
            data: row,
            changeKind: !silent && isDirty ? 'conflict' : 'updated',
            title: collection.titleOf(remoteRow),
            sourceDevice: remoteRow.modifiedByDevice ?? null,
            silent,
            restoredOn: isRestored ? remoteRow : undefined,
          })
        } else {
          const here = rowHereStands(type, written, remoteRow, localRow)
          const row =
            isRestored && here.updatedAt === remoteRow.updatedAt
              ? { ...here, updatedAt: restoredAt }
              : here
          if (row !== localRow && valueKey(row) !== valueKey(localRow)) {
            applyOps.push({
              entityType: type,
              op: 'upsert',
              uuid,
              data: row,
              changeKind: 'updated',
              title: collection.titleOf(row),
              silent: true,
              isLocalRow: true,
              restoredOn: isRestored ? remoteRow : undefined,
            })
          }
          // Local wins; clean local rows carry no attribution of their own —
          // keep the remote file's so the history isn't lost.
          if (row.modifiedByDevice == null && remoteRow.modifiedByDevice) {
            row.modifiedByDevice = remoteRow.modifiedByDevice
          }
          merged[collection.key].push(asShared(type, row, remoteRow) as never)
        }
      } else if (localRow && remoteDeadAt !== null) {
        if (remoteDeadAt > localRow.updatedAt && !base) {
          mergedTombs.set(key, {
            entityType: collection.entityType,
            uuid,
            deletedAt: remoteDeadAt,
          })
          deleteOps.push({
            entityType: collection.entityType,
            op: 'delete',
            uuid,
            changeKind: dirtyKeys.has(key) ? 'conflict' : 'removed',
            title: collection.titleOf(localRow),
          })
        } else {
          // Local edit is newer than the remote deletion, or was made without
          // knowing of it — resurrect for all.
          merged[collection.key].push({
            ...localRow,
            updatedAt: Math.max(localRow.updatedAt, remoteDeadAt + 1),
          } as never)
        }
      } else if (localRow) {
        merged[collection.key].push(localRow as never)
      } else if (remoteRow) {
        if (
          localDeadAt !== null &&
          localDeadAt >= remoteRow.updatedAt &&
          !editedRemotely.has(key)
        ) {
          // Local deletion is newer — propagate it instead of the row.
          mergedTombs.set(key, {
            entityType: collection.entityType,
            uuid,
            deletedAt: localDeadAt,
          })
        } else {
          merged[collection.key].push(remoteRow as never)
          if (collection.isKnownHere?.(uuid) === false) continue
          applyOps.push({
            entityType: collection.entityType,
            op: 'upsert',
            uuid,
            data: remoteRow,
            changeKind: 'added',
            title: collection.titleOf(remoteRow),
            sourceDevice: remoteRow.modifiedByDevice ?? null,
          })
        }
      } else {
        // Dead on both sides (or only ever a tombstone): keep the newest marker.
        const deadAt = Math.max(localDeadAt ?? 0, remoteDeadAt ?? 0)
        if (deadAt > 0) {
          mergedTombs.set(key, {
            entityType: collection.entityType,
            uuid,
            deletedAt: deadAt,
          })
        }
      }
    }
  }

  merged.tombstones = [...mergedTombs.values()].filter(
    (tomb) => tomb.deletedAt > tombstoneCutoff,
  )

  return { merged, applyOps: [...applyOps, ...deleteOps] }
}
