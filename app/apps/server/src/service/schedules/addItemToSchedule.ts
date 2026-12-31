import { and, eq, gte, max, sql } from 'drizzle-orm'

import { assertNestable } from './assertNestable'
import { biblePassageToVerseteTineriEntry } from './biblePassageToVerseteTineriEntry'
import { formatEntryReference } from './formatEntryReference'
import { getEntryVerses } from './getEntryVerses'
import { getScheduleItemById } from './getSchedules'
import { updateScheduleSearchIndex } from './search'
import { toNote } from './toNote'
import type {
  AddToScheduleInput,
  ScheduleItem,
  ScheduleItemType,
} from './types'
import { getDatabase } from '../../db'
import {
  scheduleBiblePassageVerses,
  scheduleItems,
  schedules,
  scheduleVerseteTineriEntries,
} from '../../db/schema'
import { getVerseRange, getVersesAcrossChapters } from '../bible'
import { type ConfigurableItemType, parseItemConfig } from '../schedule-items'

const DEBUG = process.env.DEBUG === 'true'

function log(level: 'debug' | 'info' | 'warning' | 'error', message: string) {
  if (level === 'debug' && !DEBUG) return
  // biome-ignore lint/suspicious/noConsole: logging utility
  console.log(`[${level.toUpperCase()}] [schedules] ${message}`)
}

/**
 * Formats a passage reference string for cross-chapter or same-chapter ranges
 */
function formatPassageReference(
  bookName: string,
  startChapter: number,
  startVerse: number,
  endChapter: number,
  endVerse: number,
  translationAbbreviation?: string,
): string {
  let ref: string
  if (startChapter === endChapter) {
    if (startVerse === endVerse) {
      ref = `${bookName} ${startChapter}:${startVerse}`
    } else {
      ref = `${bookName} ${startChapter}:${startVerse}-${endVerse}`
    }
  } else {
    ref = `${bookName} ${startChapter}:${startVerse} - ${endChapter}:${endVerse}`
  }
  return translationAbbreviation ? `${ref} - ${translationAbbreviation}` : ref
}

/**
 * Adds an item (song, slide, bible_passage, an item with settings, a Slides
 * deck or another presentation) to a schedule. Settings that don't fit the
 * item, and a presentation that would make a loop, throw before anything is
 * stored, so the API can say what is wrong with them.
 */
export function addItemToSchedule(
  input: AddToScheduleInput,
): ScheduleItem | null {
  // An item with settings (a Slides item's deck is its settings).
  const configured: {
    itemType: ConfigurableItemType & ScheduleItemType
    itemConfig: unknown
  } | null =
    input.slides !== undefined
      ? { itemType: 'slides', itemConfig: input.slides }
      : (input.media ?? null)
  const mediaConfig = configured
    ? JSON.stringify(
        parseItemConfig(configured.itemType, configured.itemConfig),
      )
    : null
  const note = toNote(input.note)
  const childScheduleId = input.childScheduleId
  if (childScheduleId !== undefined) {
    assertNestable(input.scheduleId, childScheduleId)
  }

  try {
    // A Bible passage is no longer an item type of its own: it is stored as one
    // "Versete Biblice" slide holding the whole passage, with no person name.
    // The legacy bible_passage branch below stays for the data still on disk.
    const verseteTineriEntries =
      input.verseteTineriEntries ??
      (input.biblePassage
        ? [biblePassageToVerseteTineriEntry(input.biblePassage)]
        : undefined)

    const isSong = input.songId !== undefined
    const isBiblePassage = input.biblePassage !== undefined
    const isVerseteTineri = verseteTineriEntries !== undefined
    const isScene =
      input.slideType === 'scene' && input.obsSceneName !== undefined

    let itemTypeStr = 'slide'
    if (childScheduleId !== undefined) itemTypeStr = 'schedule'
    else if (configured) itemTypeStr = configured.itemType
    else if (isSong) itemTypeStr = 'song'
    else if (isVerseteTineri) itemTypeStr = 'versete_tineri'
    else if (isScene) itemTypeStr = 'scene'

    log('debug', `Adding ${itemTypeStr} to schedule: ${input.scheduleId}`)

    const db = getDatabase()
    const now = new Date()

    let targetOrder: number

    if (input.afterItemId) {
      // Get the sort_order of the item we're inserting after
      const afterItem = db
        .select({ sortOrder: scheduleItems.sortOrder })
        .from(scheduleItems)
        .where(eq(scheduleItems.id, input.afterItemId))
        .get()

      if (!afterItem) {
        log('error', `Schedule item not found: ${input.afterItemId}`)
        return null
      }

      targetOrder = afterItem.sortOrder + 1

      // Shift all items after the target position
      db.update(scheduleItems)
        .set({
          sortOrder: sql`${scheduleItems.sortOrder} + 1`,
          updatedAt: now,
        })
        .where(
          and(
            eq(scheduleItems.scheduleId, input.scheduleId),
            gte(scheduleItems.sortOrder, targetOrder),
          ),
        )
        .run()
    } else {
      // Get the max sort_order to append at the end
      const maxOrderResult = db
        .select({ maxOrder: max(scheduleItems.sortOrder) })
        .from(scheduleItems)
        .where(eq(scheduleItems.scheduleId, input.scheduleId))
        .get()
      targetOrder = (maxOrderResult?.maxOrder ?? -1) + 1
    }

    // Insert the item
    let itemId: number

    if (childScheduleId !== undefined) {
      const result = db
        .insert(scheduleItems)
        .values({
          scheduleId: input.scheduleId,
          itemType: 'schedule',
          childScheduleId,
          note,
          sortOrder: targetOrder,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: scheduleItems.id })
        .get()
      itemId = result.id
    } else if (configured && mediaConfig) {
      const result = db
        .insert(scheduleItems)
        .values({
          scheduleId: input.scheduleId,
          itemType: configured.itemType,
          itemConfig: mediaConfig,
          note,
          sortOrder: targetOrder,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: scheduleItems.id })
        .get()
      itemId = result.id
    } else if (isSong) {
      const result = db
        .insert(scheduleItems)
        .values({
          scheduleId: input.scheduleId,
          itemType: 'song',
          songId: input.songId!,
          note,
          sortOrder: targetOrder,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: scheduleItems.id })
        .get()
      itemId = result.id
    } else if (isVerseteTineri) {
      // Handle Versete Tineri slide with entries
      const result = db
        .insert(scheduleItems)
        .values({
          scheduleId: input.scheduleId,
          itemType: 'slide',
          slideType: 'versete_tineri',
          slideContent: null, // Content is stored in entries
          note,
          sortOrder: targetOrder,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: scheduleItems.id })
        .get()
      itemId = result.id

      // Process versete tineri entries and collect data for batch insert
      const entries = verseteTineriEntries
      const entryValues: Array<{
        scheduleItemId: number
        personName: string
        translationId: number
        bookCode: string
        bookName: string
        reference: string
        text: string
        startChapter: number
        startVerse: number
        endChapter: number
        endVerse: number
        sortOrder: number
      }> = []

      for (const [i, entry] of entries.entries()) {
        // Fetch verses for this entry
        const verses = getEntryVerses(entry)

        if (verses.length === 0) {
          log(
            'warning',
            `No verses found for entry ${i}: ${entry.bookName} ${entry.startChapter}:${entry.startVerse}`,
          )
          continue
        }

        // Combine verse text
        const combinedText = verses.map((v) => v.text).join(' ')

        // Format reference
        const reference = formatEntryReference(entry)

        entryValues.push({
          scheduleItemId: itemId,
          personName: entry.personName ?? '',
          translationId: entry.translationId,
          bookCode: entry.bookCode,
          bookName: entry.bookName,
          reference,
          text: combinedText,
          startChapter: entry.startChapter,
          startVerse: entry.startVerse,
          endChapter: entry.endChapter,
          endVerse: entry.endVerse,
          sortOrder: entryValues.length, // Use current length as sort order
        })
      }

      // Batch insert all entries in a single query
      if (entryValues.length > 0) {
        db.insert(scheduleVerseteTineriEntries).values(entryValues).run()
      }

      log(
        'info',
        `Versete Tineri added with ${entryValues.length} entries (batch)`,
      )
    } else if (isBiblePassage) {
      // Handle Bible passage item
      const passage = input.biblePassage!
      const passageRef = formatPassageReference(
        passage.bookName,
        passage.startChapter,
        passage.startVerse,
        passage.endChapter,
        passage.endVerse,
        passage.translationAbbreviation,
      )

      // Fetch verses in the range
      const verses =
        passage.startChapter === passage.endChapter
          ? getVerseRange(
              passage.translationId,
              passage.bookCode,
              passage.startChapter,
              passage.startVerse,
              passage.endVerse,
            )
          : getVersesAcrossChapters(
              passage.translationId,
              passage.bookCode,
              passage.startChapter,
              passage.startVerse,
              passage.endChapter,
              passage.endVerse,
            )

      if (verses.length === 0) {
        log('error', `No verses found for passage: ${passageRef}`)
        return null
      }

      const result = db
        .insert(scheduleItems)
        .values({
          scheduleId: input.scheduleId,
          itemType: 'bible_passage',
          biblePassageReference: passageRef,
          biblePassageTranslation: passage.translationAbbreviation,
          note,
          sortOrder: targetOrder,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: scheduleItems.id })
        .get()
      itemId = result.id

      // Batch insert all verses in a single query
      if (verses.length > 0) {
        const verseValues = verses.map((verse, i) => ({
          scheduleItemId: itemId,
          verseId: verse.id,
          reference: `${verse.bookName} ${verse.chapter}:${verse.verse}`,
          text: verse.text,
          sortOrder: i,
        }))

        db.insert(scheduleBiblePassageVerses).values(verseValues).run()
      }

      log('info', `Bible passage added with ${verses.length} verses (batch)`)
    } else if (isScene) {
      // Handle Scene slide (OBS scene switch)
      const result = db
        .insert(scheduleItems)
        .values({
          scheduleId: input.scheduleId,
          itemType: 'slide',
          slideType: 'scene',
          slideContent: null,
          obsSceneName: input.obsSceneName!,
          note,
          sortOrder: targetOrder,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: scheduleItems.id })
        .get()
      itemId = result.id

      log('info', `Scene added: ${input.obsSceneName}`)
    } else {
      // Regular slide (announcement), or a blank screen
      const result = db
        .insert(scheduleItems)
        .values({
          scheduleId: input.scheduleId,
          itemType: 'slide',
          slideType: input.slideType!,
          slideContent:
            input.slideType === 'blank' ? null : input.slideContent!,
          note,
          sortOrder: targetOrder,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: scheduleItems.id })
        .get()
      itemId = result.id
    }

    // Update schedule's updated_at
    db.update(schedules)
      .set({ updatedAt: now })
      .where(eq(schedules.id, input.scheduleId))
      .run()

    // Update search index
    updateScheduleSearchIndex(input.scheduleId)

    log('info', `Item added to schedule: ${itemId}`)

    return getScheduleItemById(itemId)
  } catch (error) {
    log('error', `Failed to add item to schedule: ${error}`)
    return null
  }
}
