import { idByUuid } from './idByUuid'
import { writeSchedulePlayback } from './writeSchedulePlayback'
import type { SQLQueryBindings } from 'bun:sqlite'
import { getRawDatabase } from '../../../db'
import { createLogger } from '../../../utils/logger'
import { nestingProblem } from '../../schedules/nestingLimits'
import {
  type ResolvedLegacyBiblePassage,
  resolveLegacyBiblePassage,
} from '../../schedules/resolveLegacyBiblePassage'
import { scheduleContains } from '../../schedules/scheduleContains'
import { setOtherVersions } from '../join-edits/otherVersionsStore'
import type { LibrarySchedule } from '../types'

const logger = createLogger('sync')

/** Writes a synced program whole (its items, their verses, its kept versions); its id here. */
export function upsertLibrarySchedule(
  schedule: LibrarySchedule,
): number | null {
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
  if (schedule.otherVersions) {
    setOtherVersions('schedule', schedule.uuid, schedule.otherVersions)
  }

  // Items (and their nested verses, via CASCADE) are replaced wholesale.
  db.query('DELETE FROM schedule_items WHERE schedule_id = ?').run(scheduleId)

  const insertItem = db.query<{ id: number }, SQLQueryBindings[]>(
    `INSERT INTO schedule_items (
       schedule_id, item_type, song_id, slide_type, slide_content,
       bible_passage_reference, bible_passage_translation, obs_scene_name,
       note, item_config, child_schedule_id, advance_seconds, is_sung, sung_at,
       sort_order, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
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
      item.note ?? null,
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
