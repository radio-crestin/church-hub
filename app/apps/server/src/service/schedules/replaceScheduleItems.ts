import { and, asc, eq, notInArray } from 'drizzle-orm'

import { asSavedByOlderApp } from './asSavedByOlderApp'
import { biblePassageToVerseteTineriEntry } from './biblePassageToVerseteTineriEntry'
import { formatEntryReference } from './formatEntryReference'
import { getEntryVerses } from './getEntryVerses'
import { getScheduleById } from './getSchedules'
import { placeAddedMeanwhile } from './placeAddedMeanwhile'
import {
  type LegacyBiblePassage,
  resolveLegacyBiblePassage,
} from './resolveLegacyBiblePassage'
import { updateScheduleSearchIndex } from './search'
import { toNote } from './toNote'
import type {
  BiblePassageInput,
  OperationResult,
  SlideTemplate,
  VerseteTineriEntryInput,
} from './types'
import { getDatabase, getRawDatabase } from '../../db'
import {
  scheduleBiblePassageVerses,
  scheduleItems,
  schedules,
  scheduleVerseteTineriEntries,
} from '../../db/schema'
import { getVerse, getVerseRange, getVersesAcrossChapters } from '../bible'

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
 * Input for a single item to replace
 */
export interface ReplaceItemInput {
  /**
   * An item already in this presentation that stays as it is, with its
   * formatting, sung mark, timing and settings; only its place changes, and
   * its note when `note` is given. The other fields are ignored then.
   */
  keepItemId?: number | null
  type?: 'song' | 'slide'
  songId?: number
  slideType?: SlideTemplate
  slideContent?: string
  // Bible passage fields
  biblePassage?: BiblePassageInput
  // Versete Tineri entries
  verseteTineriEntries?: VerseteTineriEntryInput[]
  /**
   * A legacy `bible_passage` item coming back from an exported program file:
   * only a display reference, a translation abbreviation and the stored verse
   * rows. Resolved against the local Bible and stored as one "Versete Biblice"
   * slide, exactly as the database migration does.
   */
  legacyBiblePassage?: LegacyBiblePassage
  // Scene fields
  obsSceneName?: string
  /** Its note, or a blank screen's text. */
  note?: string | null
}

/**
 * Input for replacing all items in a schedule
 */
export interface ReplaceScheduleItemsInput {
  scheduleId: number
  items: ReplaceItemInput[]
  /**
   * Refused, with nothing changed, when a passage isn't in this Bible
   * (`skippedItems` says which); without it the others are saved.
   */
  allOrNothing?: boolean
  /**
   * The entries the presentation had when the text now saved was opened: one
   * added since stays, where it is, and one removed since stays removed.
   * An app from before v0.1.131 doesn't say (asSavedByOlderApp).
   */
  openedItemIds?: number[]
}

/**
 * Skipped item info returned when verses are not found
 */
export interface SkippedItem {
  index: number
  type: 'bible_passage' | 'versete_tineri_entry'
  reference: string
  reason: string
}

/**
 * Result of replace operation
 */
export interface ReplaceScheduleItemsResult extends OperationResult {
  schedule?: {
    id: number
    title: string
    itemCount: number
  }
  skippedItems?: SkippedItem[]
}

/** The presentation's items, in order. */
const itemIdsOf = (scheduleId: number): number[] =>
  getDatabase()
    .select({ id: scheduleItems.id })
    .from(scheduleItems)
    .where(eq(scheduleItems.scheduleId, scheduleId))
    .orderBy(asc(scheduleItems.sortOrder), asc(scheduleItems.id))
    .all()
    .map(({ id }) => id)

/**
 * The items that stay: those kept (`keepItemId`), each checked to be in the
 * presentation once, and those added since the text was opened.
 */
function itemsThatStay(input: ReplaceScheduleItemsInput, there: number[]) {
  const opened = input.openedItemIds
  if (opened !== undefined && !Array.isArray(opened)) {
    throw new Error('openedItemIds must be a list')
  }
  const kept = input.items
    .flatMap(({ keepItemId }) => keepItemId ?? [])
    .filter((id) => there.includes(id) || !opened?.includes(id))
  if (
    new Set(kept).size < kept.length ||
    kept.some((id) => !there.includes(id))
  ) {
    throw new Error('The presentation changed meanwhile: open it again')
  }
  const known = new Set([...(opened ?? there), ...kept])
  return { kept, added: new Set(there.filter((id) => !known.has(id))) }
}

/**
 * Replaces the items of a schedule with those given, keeping the ones named
 * by `keepItemId`: all of it, or nothing when something fails.
 */
export function replaceScheduleItems(
  input: ReplaceScheduleItemsInput,
): ReplaceScheduleItemsResult {
  let skippedItems: SkippedItem[] | undefined
  try {
    return getRawDatabase().transaction(() => {
      const result = replaceItems(input)
      skippedItems = result.skippedItems
      if (input.allOrNothing && skippedItems) {
        throw new Error('Some passages are not in this Bible')
      }
      return result
    })()
  } catch (error) {
    log('error', `Failed to replace schedule items: ${error}`)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      skippedItems,
    }
  }
}

/** Optimized with batch inserts for verses and entries. */
function replaceItems(
  request: ReplaceScheduleItemsInput,
): ReplaceScheduleItemsResult {
  log('debug', `Replacing items in schedule: ${request.scheduleId}`)

  const db = getDatabase()
  const now = new Date()

  // Verify schedule exists
  const schedule = getScheduleById(request.scheduleId)
  if (!schedule) {
    throw new Error('Schedule not found')
  }
  // No entries at all: the presentation is emptied, by any version.
  const input =
    request.openedItemIds === undefined && request.items.length > 0
      ? asSavedByOlderApp(request, schedule.items)
      : request

  // Delete the items of this schedule that don't stay
  const there = itemIdsOf(input.scheduleId)
  const { kept, added } = itemsThatStay(input, there)
  db.delete(scheduleItems)
    .where(
      and(
        eq(scheduleItems.scheduleId, input.scheduleId),
        notInArray(scheduleItems.id, [...kept, ...added]),
      ),
    )
    .run()

  log('debug', `Deleted existing items for schedule: ${input.scheduleId}`)

  // Track skipped items for validation feedback
  const skippedItems: SkippedItem[] = []

  // Collect all verses and entries for batch insert
  const allVerseInserts: {
    scheduleItemId: number
    verseId: number
    reference: string
    text: string
    sortOrder: number
  }[] = []

  const allVtEntryInserts: {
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
  }[] = []

  // Insert new items with correct sort order
  for (const [i, item] of input.items.entries()) {
    const note = toNote(item.note)
    if (item.keepItemId != null) {
      // Removed by someone else since the text was opened.
      if (!kept.includes(item.keepItemId)) continue
      db.update(scheduleItems)
        .set({
          sortOrder: i,
          updatedAt: now,
          ...(item.note === undefined ? {} : { note }),
        })
        .where(eq(scheduleItems.id, item.keepItemId))
        .run()
      continue
    }

    // A Bible passage is no longer an item type of its own: it becomes one
    // "Versete Biblice" slide holding the whole passage, with no person name.
    const vtEntries =
      item.verseteTineriEntries ??
      (item.biblePassage
        ? [biblePassageToVerseteTineriEntry(item.biblePassage)]
        : undefined)

    if (item.type === 'song' && item.songId) {
      db.insert(scheduleItems)
        .values({
          scheduleId: input.scheduleId,
          itemType: 'song',
          songId: item.songId,
          note,
          sortOrder: i,
          createdAt: now,
          updatedAt: now,
        })
        .run()
    } else if (vtEntries) {
      // Handle Versete Tineri slide with entries
      const result = db
        .insert(scheduleItems)
        .values({
          scheduleId: input.scheduleId,
          itemType: 'slide',
          slideType: 'versete_tineri',
          slideContent: null,
          note,
          sortOrder: i,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: scheduleItems.id })
        .get()
      const itemId = result.id

      // Collect versete tineri entries for batch insert
      const entries = vtEntries
      for (const [j, entry] of entries.entries()) {
        const entryRef = formatEntryReference(entry)

        // Validate that start and end verses exist
        const startVerseExists = getVerse(
          entry.translationId,
          entry.bookCode,
          entry.startChapter,
          entry.startVerse,
        )
        const endVerseExists = getVerse(
          entry.translationId,
          entry.bookCode,
          entry.endChapter,
          entry.endVerse,
        )

        if (!startVerseExists || !endVerseExists) {
          const missingPart = !startVerseExists
            ? `${entry.startChapter}:${entry.startVerse}`
            : `${entry.endChapter}:${entry.endVerse}`
          log(
            'warning',
            `Invalid verse in VT entry ${j}: ${entryRef} (${missingPart} does not exist)`,
          )
          skippedItems.push({
            index: i,
            type: 'versete_tineri_entry',
            reference: entry.personName
              ? `${entry.personName} - ${entryRef}`
              : entryRef,
            reason: 'verses_not_found',
          })
          continue
        }

        // Fetch verses for this entry
        const verses = getEntryVerses(entry)

        if (verses.length === 0) {
          log('warning', `No verses found for entry ${j}: ${entryRef}`)
          skippedItems.push({
            index: i,
            type: 'versete_tineri_entry',
            reference: entry.personName
              ? `${entry.personName} - ${entryRef}`
              : entryRef,
            reason: 'verses_not_found',
          })
          continue
        }

        // Combine verse text
        const combinedText = verses.map((v) => v.text).join(' ')

        allVtEntryInserts.push({
          scheduleItemId: itemId,
          personName: entry.personName ?? '',
          translationId: entry.translationId,
          bookCode: entry.bookCode,
          bookName: entry.bookName,
          reference: entryRef,
          text: combinedText,
          startChapter: entry.startChapter,
          startVerse: entry.startVerse,
          endChapter: entry.endChapter,
          endVerse: entry.endVerse,
          sortOrder: j,
        })
      }

      log('debug', `Versete Tineri prepared with ${entries.length} entries`)
    } else if (item.legacyBiblePassage) {
      // A legacy `bible_passage` item from an exported program: resolve it
      // against the local Bible and store the merged shape, exactly as the
      // database migration does. Unresolvable passages are reported, never
      // guessed at.
      const resolution = resolveLegacyBiblePassage(
        getRawDatabase(),
        item.legacyBiblePassage,
      )

      if (!resolution.ok) {
        log(
          'warning',
          `Legacy bible passage could not be resolved: ${item.legacyBiblePassage.reference ?? ''} (${resolution.reason})`,
        )
        skippedItems.push({
          index: i,
          type: 'bible_passage',
          reference: item.legacyBiblePassage.reference ?? '',
          reason: resolution.reason,
        })
        continue
      }

      const result = db
        .insert(scheduleItems)
        .values({
          scheduleId: input.scheduleId,
          itemType: 'slide',
          slideType: 'versete_tineri',
          slideContent: null,
          note,
          sortOrder: i,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: scheduleItems.id })
        .get()

      allVtEntryInserts.push({
        scheduleItemId: result.id,
        ...resolution.entry,
        sortOrder: 0,
      })

      log('debug', `Legacy bible passage merged: ${resolution.entry.reference}`)
    } else if (item.biblePassage) {
      // Handle Bible passage item
      const passage = item.biblePassage
      const passageRef = formatPassageReference(
        passage.bookName,
        passage.startChapter,
        passage.startVerse,
        passage.endChapter,
        passage.endVerse,
        passage.translationAbbreviation,
      )

      // Validate that start and end verses exist
      const startVerseExists = getVerse(
        passage.translationId,
        passage.bookCode,
        passage.startChapter,
        passage.startVerse,
      )
      const endVerseExists = getVerse(
        passage.translationId,
        passage.bookCode,
        passage.endChapter,
        passage.endVerse,
      )

      if (!startVerseExists || !endVerseExists) {
        const missingPart = !startVerseExists
          ? `${passage.startChapter}:${passage.startVerse}`
          : `${passage.endChapter}:${passage.endVerse}`
        log(
          'warning',
          `Invalid verse reference: ${passageRef} (${missingPart} does not exist)`,
        )
        skippedItems.push({
          index: i,
          type: 'bible_passage',
          reference: passageRef,
          reason: 'verses_not_found',
        })
        continue
      }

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
        log('warning', `No verses found for passage: ${passageRef}`)
        skippedItems.push({
          index: i,
          type: 'bible_passage',
          reference: passageRef,
          reason: 'verses_not_found',
        })
        continue
      }

      const result = db
        .insert(scheduleItems)
        .values({
          scheduleId: input.scheduleId,
          itemType: 'bible_passage',
          biblePassageReference: passageRef,
          biblePassageTranslation: passage.translationAbbreviation,
          note,
          sortOrder: i,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: scheduleItems.id })
        .get()
      const itemId = result.id

      // Collect verses for batch insert
      for (const [j, verse] of verses.entries()) {
        allVerseInserts.push({
          scheduleItemId: itemId,
          verseId: verse.id,
          reference: `${verse.bookName} ${verse.chapter}:${verse.verse}`,
          text: verse.text,
          sortOrder: j,
        })
      }

      log('debug', `Bible passage prepared with ${verses.length} verses`)
    } else if (item.slideType === 'scene' && item.obsSceneName) {
      // Handle Scene slide (OBS scene switch)
      db.insert(scheduleItems)
        .values({
          scheduleId: input.scheduleId,
          itemType: 'slide',
          slideType: 'scene',
          slideContent: null,
          obsSceneName: item.obsSceneName,
          note,
          sortOrder: i,
          createdAt: now,
          updatedAt: now,
        })
        .run()

      log('debug', `Scene item added: ${item.obsSceneName}`)
    } else if (item.slideType === 'blank') {
      db.insert(scheduleItems)
        .values({
          scheduleId: input.scheduleId,
          itemType: 'slide',
          slideType: 'blank',
          note,
          sortOrder: i,
          createdAt: now,
          updatedAt: now,
        })
        .run()
    } else if (item.type === 'slide' && item.slideType && item.slideContent) {
      db.insert(scheduleItems)
        .values({
          scheduleId: input.scheduleId,
          itemType: 'slide',
          slideType: item.slideType,
          slideContent: item.slideContent,
          note,
          sortOrder: i,
          createdAt: now,
          updatedAt: now,
        })
        .run()
    }
  }

  // Batch insert all verses at once
  if (allVerseInserts.length > 0) {
    db.insert(scheduleBiblePassageVerses).values(allVerseInserts).run()
    log('debug', `Batch inserted ${allVerseInserts.length} verses`)
  }

  // Batch insert all versete tineri entries at once
  if (allVtEntryInserts.length > 0) {
    db.insert(scheduleVerseteTineriEntries).values(allVtEntryInserts).run()
    log('debug', `Batch inserted ${allVtEntryInserts.length} VT entries`)
  }

  if (added.size > 0) {
    const saved = itemIdsOf(input.scheduleId).filter((id) => !added.has(id))
    for (const [sortOrder, id] of placeAddedMeanwhile(
      saved,
      there,
      added,
    ).entries()) {
      db.update(scheduleItems)
        .set({ sortOrder })
        .where(eq(scheduleItems.id, id))
        .run()
    }
  }

  // Update schedule's updated_at
  db.update(schedules)
    .set({ updatedAt: now })
    .where(eq(schedules.id, input.scheduleId))
    .run()

  // Update search index
  updateScheduleSearchIndex(input.scheduleId)

  log(
    'info',
    `Replaced ${input.items.length} items in schedule: ${input.scheduleId}`,
  )

  return {
    success: true,
    schedule: {
      id: input.scheduleId,
      title: schedule.title,
      itemCount: input.items.length,
    },
    skippedItems: skippedItems.length > 0 ? skippedItems : undefined,
  }
}
