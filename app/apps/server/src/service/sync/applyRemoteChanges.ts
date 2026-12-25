import { MAX_SLIDES_PER_SONG, MAX_SYNC_UPDATES } from './constants'
import { COLLECTION_BY_TYPE } from './libraryCollections'
import { adoptByName } from './records/adoptByName'
import { idByUuid } from './records/idByUuid'
import { insertSongSlides } from './records/insertSongSlides'
import { writeSchedulePlayback } from './records/writeSchedulePlayback'
import type {
  ApplyOp,
  LibraryCategory,
  LibraryGroup,
  LibrarySchedule,
  LibrarySong,
  LibraryTombstone,
} from './types'
import { writeUntracked } from './writeUntracked'
import type { SQLQueryBindings } from 'bun:sqlite'
import { getRawDatabase } from '../../db'
import { saveInBackground } from '../../db/writeTurns'
import { createLogger } from '../../utils/logger'
import { inSlices, yieldToRequests } from '../../utils/requestPriority'
import { chatMemberIds } from '../chat-keys/chatMemberIds'
import { rotateChatKeyIfMemberLeft } from '../chat-keys/rotateChatKeyIfMemberLeft'
import { nestingProblem } from '../schedules/nestingLimits'
import {
  type ResolvedLegacyBiblePassage,
  resolveLegacyBiblePassage,
} from '../schedules/resolveLegacyBiblePassage'
import { scheduleContains } from '../schedules/scheduleContains'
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

function upsertSong(song: LibrarySong): number | null {
  const db = getRawDatabase()
  const categoryId = song.categoryUuid
    ? idByUuid('song_categories', song.categoryUuid)
    : null
  const groupId = song.groupUuid
    ? idByUuid('song_groups', song.groupUuid)
    : null

  db.query(
    `INSERT INTO songs (
       uuid, title, category_id, song_group_id, source_filename, author,
       copyright, ccli, tempo, time_signature, theme, alt_theme, hymn_number,
       key_line, presentation_order, alternate_titles, presentation_count,
       last_presented_at, last_manual_edit, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (uuid) DO UPDATE SET
       title = excluded.title, category_id = excluded.category_id,
       song_group_id = excluded.song_group_id,
       source_filename = excluded.source_filename, author = excluded.author,
       copyright = excluded.copyright, ccli = excluded.ccli,
       tempo = excluded.tempo, time_signature = excluded.time_signature,
       theme = excluded.theme, alt_theme = excluded.alt_theme,
       hymn_number = excluded.hymn_number, key_line = excluded.key_line,
       presentation_order = excluded.presentation_order,
       alternate_titles = excluded.alternate_titles,
       presentation_count = excluded.presentation_count,
       last_presented_at = excluded.last_presented_at,
       last_manual_edit = excluded.last_manual_edit,
       updated_at = excluded.updated_at`,
  ).run(
    song.uuid,
    song.title,
    categoryId,
    groupId,
    song.sourceFilename,
    song.author,
    song.copyright,
    song.ccli,
    song.tempo,
    song.timeSignature,
    song.theme,
    song.altTheme,
    song.hymnNumber,
    song.keyLine,
    song.presentationOrder,
    song.alternateTitles ?? null,
    song.presentationCount,
    song.lastPresentedAt,
    song.lastManualEdit,
    song.createdAt,
    song.updatedAt,
  )

  const songId = idByUuid('songs', song.uuid)
  if (songId === null) return null
  if (song.background !== undefined) {
    db.query('UPDATE songs SET background = ? WHERE id = ?').run(
      song.background,
      songId,
    )
  }

  // Its tags, by uuid (tags are applied before songs); a library written
  // before songs carried them leaves them as they are.
  if (song.tagUuids) {
    db.query('DELETE FROM song_tag_assignments WHERE song_id = ?').run(songId)
    const assign = db.query(
      `INSERT OR IGNORE INTO song_tag_assignments (song_id, tag_id)
       SELECT ?, id FROM song_tags WHERE uuid = ?`,
    )
    for (const tagUuid of song.tagUuids) assign.run(songId, tagUuid)
  }

  // Slides are replaced wholesale — the aggregate's newer version won.
  db.query('DELETE FROM song_slides WHERE song_id = ?').run(songId)
  insertSongSlides(songId, song)
  return songId
}

/** A song with more slides than any real one: logged, left out. */
function tooManySlides(song: LibrarySong): boolean {
  if (song.slides.length <= MAX_SLIDES_PER_SONG) return false
  logger.warning(
    `Song "${song.title}" (${song.uuid}) has ${song.slides.length} slides, over ${MAX_SLIDES_PER_SONG}: left out`,
  )
  return true
}

function upsertSchedule(schedule: LibrarySchedule): number | null {
  const db = getRawDatabase()
  db.query(
    `INSERT INTO schedules (uuid, title, description, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (uuid) DO UPDATE SET
       title = excluded.title, description = excluded.description,
       updated_at = excluded.updated_at`,
  ).run(
    schedule.uuid,
    schedule.title,
    schedule.description,
    schedule.createdAt,
    schedule.updatedAt,
  )

  const scheduleId = idByUuid('schedules', schedule.uuid)
  if (scheduleId === null) return null
  if (schedule.playback) writeSchedulePlayback(scheduleId, schedule.playback)

  // Items (and their nested verses, via CASCADE) are replaced wholesale.
  db.query('DELETE FROM schedule_items WHERE schedule_id = ?').run(scheduleId)

  const insertItem = db.query<{ id: number }, SQLQueryBindings[]>(
    `INSERT INTO schedule_items (
       schedule_id, item_type, song_id, slide_type, slide_content,
       bible_passage_reference, bible_passage_translation, obs_scene_name,
       item_config, child_schedule_id, advance_seconds, is_sung, sung_at,
       sort_order, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  )
  const insertVerse = db.query(
    `INSERT INTO schedule_bible_passage_verses (schedule_item_id, verse_id, reference, text, sort_order)
     VALUES (?, ?, ?, ?, ?)`,
  )
  const insertVt = db.query(
    `INSERT INTO schedule_versete_tineri_entries (
       schedule_item_id, person_name, translation_id, book_code, book_name,
       reference, text, start_chapter, start_verse, end_chapter, end_verse, sort_order
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  const verseExists = db.query<{ id: number }, [number]>(
    'SELECT id FROM bible_verses WHERE id = ?',
  )

  for (const item of schedule.items) {
    // A presentation it plays that this device doesn't have yet is left out:
    // an item playing nothing has nothing to show.
    const childScheduleId = item.childScheduleUuid
      ? idByUuid('schedules', item.childScheduleUuid)
      : null
    if (item.itemType === 'schedule' && childScheduleId === null) {
      logger.warning(
        `Schedule "${schedule.title}": presentation ${item.childScheduleUuid ?? '?'} missing locally, item left out`,
      )
      continue
    }
    // Held to the same rules as one added here: no loop, within the limits.
    const nestingIssue =
      childScheduleId === null
        ? null
        : scheduleContains(childScheduleId, scheduleId)
          ? 'it would make a loop'
          : nestingProblem(scheduleId, childScheduleId)
    if (nestingIssue) {
      logger.warning(
        `Schedule "${schedule.title}": presentation ${item.childScheduleUuid ?? '?'} left out: ${nestingIssue}`,
      )
      continue
    }
    const songId = item.songUuid ? idByUuid('songs', item.songUuid) : null
    if (item.itemType === 'song' && item.songUuid && songId === null) {
      logger.warning(
        `Schedule "${schedule.title}": song ${item.songUuid} missing locally, keeping item without song link`,
      )
    }

    // A remote library can still carry legacy `bible_passage` items. They are
    // converted to the merged "Versete Biblice" shape on the way in, exactly as
    // the database migration does. A passage that cannot be resolved against
    // the local Bible is stored unchanged rather than mangled — the read paths
    // still understand the old shape.
    let itemType = item.itemType
    let slideType = item.slideType
    let mergedEntry: ResolvedLegacyBiblePassage | null = null
    if (item.itemType === 'bible_passage') {
      const resolution = resolveLegacyBiblePassage(db, {
        reference: item.biblePassageReference,
        translationAbbreviation: item.biblePassageTranslation,
        verses: item.bibleVerses,
      })
      if (resolution.ok) {
        itemType = 'slide'
        slideType = 'versete_tineri'
        mergedEntry = resolution.entry
      } else {
        logger.warning(
          `Schedule "${schedule.title}": bible passage "${item.biblePassageReference ?? ''}" could not be merged (${resolution.reason}), keeping it as-is`,
        )
      }
    }

    const inserted = insertItem.get(
      scheduleId,
      itemType,
      songId,
      slideType,
      item.slideContent,
      mergedEntry ? null : item.biblePassageReference,
      mergedEntry ? null : item.biblePassageTranslation,
      item.obsSceneName,
      item.itemConfig ?? null,
      childScheduleId,
      item.advanceSeconds ?? null,
      item.isSung ?? 0,
      item.sungAt ?? null,
      item.sortOrder,
      schedule.updatedAt,
      schedule.updatedAt,
    )
    if (!inserted) continue

    if (mergedEntry) {
      insertVt.run(
        inserted.id,
        mergedEntry.personName,
        mergedEntry.translationId,
        mergedEntry.bookCode,
        mergedEntry.bookName,
        mergedEntry.reference,
        mergedEntry.text,
        mergedEntry.startChapter,
        mergedEntry.startVerse,
        mergedEntry.endChapter,
        mergedEntry.endVerse,
        0,
      )
    }

    for (const verse of mergedEntry ? [] : item.bibleVerses) {
      // The verse row references the local bible DB; skip verses whose id does
      // not exist here (different bible data set) — reference/text are kept on
      // matching installs, which is the overwhelmingly common case.
      if (!verseExists.get(verse.verseId)) {
        logger.warning(
          `Schedule "${schedule.title}": bible verse ${verse.verseId} not in local bible, skipping`,
        )
        continue
      }
      insertVerse.run(
        inserted.id,
        verse.verseId,
        verse.reference,
        verse.text,
        verse.sortOrder,
      )
    }
    for (const entry of item.verseteTineri) {
      insertVt.run(
        inserted.id,
        entry.personName ?? '',
        entry.translationId,
        entry.bookCode,
        entry.bookName,
        entry.reference,
        entry.text,
        entry.startChapter,
        entry.startVerse,
        entry.endChapter,
        entry.endVerse,
        entry.sortOrder,
      )
    }
  }
  return scheduleId
}

export interface ApplyResult {
  appliedCount: number
  /** Non-silent applied ops, for the WebSocket notification payload. */
  reportedCount: number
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
  { since, deleted, commit = () => {}, onSongs }: ApplyOptions,
): Promise<ApplyResult> {
  const db = getRawDatabase()
  if (ops.length === 0) {
    await saveInBackground(() => db.transaction(commit).immediate())
    return { appliedCount: 0, reportedCount: 0 }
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
          localId = upsertSong(op.data as LibrarySong)
          break
        case 'schedule':
          localId = upsertSchedule(op.data as LibrarySchedule)
          if (localId !== null) updateScheduleSearchIndex(localId)
          break
        default:
          localId = records?.upsert(op.data as never) ?? null
      }
      // The local row now equals the applied remote version; a resurrected
      // entity must also drop its local tombstone.
      db.query(
        'DELETE FROM sync_tombstones WHERE entity_type = ? AND entity_uuid = ?',
      ).run(op.entityType, op.uuid)
    }

    // Either way the local state now matches the merged file for this key.
    db.query(
      'DELETE FROM sync_pending WHERE entity_type = ? AND entity_uuid = ?',
    ).run(op.entityType, op.uuid)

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
    if (edited.has(pendingKey(op.entityType, op.uuid))) return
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
    commit()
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
    onSongs?.(songIds)
  })
  // A large apply lets the work waiting run before its last step too.
  if (slices > 1) await yieldToRequests()
  await writeUntracked(finish)
  if (chatMembers) {
    await saveInBackground(() => rotateChatKeyIfMemberLeft(chatMembers))
  }

  logger.info(`Applied ${appliedCount} remote change(s) from library sync`)
  return { appliedCount, reportedCount }
}
