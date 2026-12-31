import { MAX_SLIDES_PER_SONG, MAX_SYNC_UPDATES } from './constants'
import { setEditBase } from './join-edits/editBases'
import { COLLECTION_BY_TYPE } from './libraryCollections'
import { queueRestored } from './queueRestored'
import { adoptByName } from './records/adoptByName'
import { idByUuid } from './records/idByUuid'
import { upsertLibrarySchedule } from './records/upsertLibrarySchedule'
import { upsertLibrarySong } from './records/upsertLibrarySong'
import type {
  ApplyOp,
  LibraryCategory,
  LibraryGroup,
  LibrarySchedule,
  LibrarySong,
  LibraryTombstone,
} from './types'
import { keepUnknownFields } from './unknown-fields/unknownFieldsStore'
import { writeUntracked } from './writeUntracked'
import { getRawDatabase } from '../../db'
import { saveInBackground } from '../../db/writeTurns'
import { createLogger } from '../../utils/logger'
import { inSlices, yieldToRequests } from '../../utils/requestPriority'
import { chatMemberIds } from '../chat-keys/chatMemberIds'
import { rotateChatKeyIfMemberLeft } from '../chat-keys/rotateChatKeyIfMemberLeft'
import {
  removeFromScheduleSearchIndex,
  updateScheduleSearchIndex,
} from '../schedules/search'
import { removeFromSearchIndex, writeSongsSearchIndex } from '../songs/search'

const logger = createLogger('sync')

function upsertCategory(category: LibraryCategory): number | null {
  // A new PC's own categories have the church's names under other uuids.
  adoptByName('song_categories', category.uuid, category.name)
  const db = getRawDatabase()
  db.query(
    `INSERT INTO song_categories (uuid, name, priority, is_hidden, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (uuid) DO UPDATE SET
       name = excluded.name, priority = excluded.priority,
       is_hidden = excluded.is_hidden, updated_at = excluded.updated_at`,
  ).run(
    category.uuid,
    category.name,
    category.priority,
    category.isHidden,
    category.createdAt,
    category.updatedAt,
  )
  return idByUuid('song_categories', category.uuid)
}

function upsertGroup(group: LibraryGroup): number | null {
  const db = getRawDatabase()
  // primary_song_id is fixed up after songs are applied (it may point at a
  // song this same sync cycle is about to insert).
  db.query(
    `INSERT INTO song_groups (uuid, canonical_title, created_at, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (uuid) DO UPDATE SET
       canonical_title = excluded.canonical_title,
       updated_at = excluded.updated_at`,
  ).run(group.uuid, group.canonicalTitle, group.createdAt, group.updatedAt)
  return idByUuid('song_groups', group.uuid)
}

/** A song with more slides than any real one: logged, left out. */
function tooManySlides(song: LibrarySong): boolean {
  if (song.slides.length <= MAX_SLIDES_PER_SONG) return false
  logger.warning(
    `Song "${song.title}" (${song.uuid}) has ${song.slides.length} slides, over ${MAX_SLIDES_PER_SONG}: left out`,
  )
  return true
}

export interface ApplyResult {
  appliedCount: number
  /** Non-silent applied ops, for the WebSocket notification payload. */
  reportedCount: number
  /** A row of `mergeAgain` was edited here meanwhile: `commit` didn't run. */
  isOvertaken: boolean
}

export interface ApplyOptions {
  /**
   * The newest edit made here that the merge saw (getLatestPendingSeq, read
   * before the local rows): a row edited after it keeps the edit.
   */
  since: number
  /** The deletions made here that the merge saw: a row deleted after it stays so. */
  deleted: LibraryTombstone[]
  /**
   * Runs in the last transaction (where the reads got to): never before the
   * rows.
   */
  commit?: () => void
  /**
   * The rows (`entityType:uuid`) whose remote change must meet the edits
   * made here, not lose to them (join-edits): one edited after the merge,
   * and so left out, has to be read and merged again.
   */
  mergeAgain?: ReadonlySet<string>
  /** Queues the rows that bring something back to the church (restoredOn). */
  sendsRestored?: boolean
  /** Hears the songs each piece wrote or removed, once it is saved. */
  onSongs?: (songIds: number[]) => void
}

const pendingKey = (entityType: string, uuid: string) => `${entityType}:${uuid}`

/**
 * The rows edited or deleted on this device since the merge: it never saw
 * those edits, so they stay as they are and go out with the next cycle, never
 * overwritten by an older remote row.
 */
function editedSince(since: number, deleted: LibraryTombstone[]): Set<string> {
  const rows = getRawDatabase()
    .query<{ entity_type: string; entity_uuid: string }, [number, string]>(
      `SELECT entity_type, entity_uuid FROM sync_pending WHERE seq > ?
       UNION ALL
       SELECT entity_type, entity_uuid FROM sync_tombstones
        WHERE (entity_type, entity_uuid, deleted_at) NOT IN (
          SELECT value ->> 'entityType', value ->> 'uuid', value ->> 'deletedAt'
            FROM json_each(?))`,
    )
    .all(since, JSON.stringify(deleted))
  return new Set(
    rows.map((row) => pendingKey(row.entity_type, row.entity_uuid)),
  )
}

/**
 * Applies remote-driven changes to the local database with the
 * change-tracking triggers suppressed, then refreshes the search indexes
 * and records user-facing entries in the sync_updates feed. A large apply
 * (a church's whole library on a first join) runs in slices, a transaction
 * each and its rows indexed for search, letting the app's requests in
 * between (requestPriority): a row edited here meanwhile keeps the edit.
 * A user or role changed elsewhere that took `chat.use` from someone (or
 * deactivated them) makes a new chat key generation, as it would here.
 */
export async function applyRemoteChanges(
  ops: ApplyOp[],
  {
    since,
    deleted,
    commit = () => {},
    mergeAgain = new Set(),
    sendsRestored = false,
    onSongs,
  }: ApplyOptions,
): Promise<ApplyResult> {
  const db = getRawDatabase()
  const written = new Set<string>()
  let isOvertaken = false
  const commitUnlessOvertaken = () => {
    isOvertaken =
      mergeAgain.size > 0 &&
      [...editedSince(since, deleted)].some(
        (key) => mergeAgain.has(key) && !written.has(key),
      )
    if (!isOvertaken) commit()
  }
  if (ops.length === 0) {
    await saveInBackground(() =>
      db.transaction(commitUnlessOvertaken).immediate(),
    )
    return { appliedCount: 0, reportedCount: 0, isOvertaken }
  }

  const chatMembers = ops.some(
    (op) => op.entityType === 'user' || op.entityType === 'role',
  )
    ? chatMemberIds()
    : null
  let appliedCount = 0
  let reportedCount = 0
  let edited = new Set<string>()
  const sliceSongs: number[] = []
  const removedSongs: number[] = []
  const groupPrimaryFixups: LibraryGroup[] = []

  /** Writes `op`; its local id, or undefined when it is left out. */
  const writeOp = (op: ApplyOp): number | null | undefined => {
    const { table, uuidColumn, records } = COLLECTION_BY_TYPE[op.entityType]
    let localId: number | null = null

    if (op.op === 'delete') {
      localId = idByUuid(table, op.uuid, uuidColumn)
      if (localId !== null) {
        if (op.entityType === 'song') {
          removeFromSearchIndex(localId)
          removedSongs.push(localId)
        }
        if (op.entityType === 'schedule') {
          removeFromScheduleSearchIndex(localId)
        }
        db.query(`DELETE FROM ${table} WHERE id = ?`).run(localId)
      }
      localId = null
    } else if (op.op === 'keep') {
      localId = idByUuid(table, op.uuid, uuidColumn)
    } else if (op.data) {
      switch (op.entityType) {
        case 'song_category':
          localId = upsertCategory(op.data as LibraryCategory)
          break
        case 'song_group':
          localId = upsertGroup(op.data as LibraryGroup)
          break
        case 'song':
          if (tooManySlides(op.data as LibrarySong)) return undefined
          localId = upsertLibrarySong(op.data as LibrarySong)
          break
        case 'schedule':
          localId = upsertLibrarySchedule(op.data as LibrarySchedule)
          if (localId !== null) updateScheduleSearchIndex(localId)
          break
        default:
          localId = records?.upsert(op.data as never) ?? null
      }
      keepUnknownFields(op.entityType, op.data)
      // The local row now equals the applied remote version; a resurrected
      // entity must also drop its local tombstone.
      db.query(
        'DELETE FROM sync_tombstones WHERE entity_type = ? AND entity_uuid = ?',
      ).run(op.entityType, op.uuid)
    }

    if (op.joinedOn) {
      // This device's edits, still to send, now stand on the remote row.
      setEditBase(op.entityType, op.joinedOn)
    } else if (!op.isLocalRow) {
      // The local state now matches the merged file for this key.
      for (const table of ['sync_pending', 'sync_edit_bases']) {
        db.query(
          `DELETE FROM ${table} WHERE entity_type = ? AND entity_uuid = ?`,
        ).run(op.entityType, op.uuid)
      }
    }

    if (sendsRestored) queueRestored(op)

    if (!op.silent) {
      db.query(
        `INSERT INTO sync_updates (entity_type, entity_uuid, local_id, change_kind, title, source_device, detail, occurred_at, seen)
         VALUES (?, ?, ?, ?, ?, ?, ?, unixepoch(), 0)`,
      ).run(
        op.entityType,
        op.uuid,
        localId,
        op.changeKind,
        op.title,
        op.sourceDevice ?? null,
        op.detail ?? null,
      )
    }
    return localId
  }

  /**
   * Applies `op` on its own savepoint: one that can't be written (a field
   * it lacks, a value of the wrong kind) is rolled back whole, logged and
   * left out, and the ops after it still apply; the sync never wedges on it.
   */
  const applyOp = (op: ApplyOp) => {
    if (edited.has(pendingKey(op.entityType, op.uuid))) {
      // The edit made meanwhile stays; it goes out with what it can't know.
      if (op.data) keepUnknownFields(op.entityType, op.data)
      return
    }
    let localId: number | null | undefined
    try {
      localId = db.transaction(() => writeOp(op))()
    } catch (error) {
      logger.warning(
        `${op.entityType} "${op.title}" (${op.uuid}) can't be applied, left out: ${error instanceof Error ? error.message : error}`,
      )
      return
    }
    if (localId === undefined) return
    written.add(pendingKey(op.entityType, op.uuid))
    if (op.entityType === 'song' && localId !== null) sliceSongs.push(localId)
    if (op.entityType === 'song_group' && op.data) {
      groupPrimaryFixups.push(op.data as LibraryGroup)
    }
    appliedCount++
    if (!op.silent) reportedCount++
  }

  const finish = () => {
    // Second pass: group -> primary song links may target songs inserted above.
    for (const group of groupPrimaryFixups) {
      const primaryId = group.primarySongUuid
        ? idByUuid('songs', group.primarySongUuid)
        : null
      db.query('UPDATE song_groups SET primary_song_id = ? WHERE uuid = ?').run(
        primaryId,
        group.uuid,
      )
    }

    // Keep the updates feed bounded: drop the oldest already-seen entries.
    db.query(
      `DELETE FROM sync_updates WHERE seen = 1 AND id NOT IN (
         SELECT id FROM sync_updates ORDER BY id DESC LIMIT ?
       )`,
    ).run(MAX_SYNC_UPDATES)
    commitUnlessOvertaken()
  }

  let slices = 0
  await inSlices(ops, applyOp, async (run) => {
    slices++
    await writeUntracked(() => {
      // Read in the slice's own turn: nothing is edited until it is saved.
      edited = editedSince(since, deleted)
      run()
      // Its songs' search index, in the same transaction: one commit.
      writeSongsSearchIndex(sliceSongs)
    })
    // Emptied whether or not anyone hears: the next slice indexes its own.
    const songIds = [...sliceSongs.splice(0), ...removedSongs.splice(0)]
    if (songIds.length > 0) onSongs?.(songIds)
  })
  // A large apply lets the work waiting run before its last step too.
  if (slices > 1) await yieldToRequests()
  await writeUntracked(finish)
  if (chatMembers) {
    await saveInBackground(() => rotateChatKeyIfMemberLeft(chatMembers))
  }

  logger.info(`Applied ${appliedCount} remote change(s) from library sync`)
  return { appliedCount, reportedCount, isOvertaken }
}
