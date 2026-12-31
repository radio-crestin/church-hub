import { and, eq, sql } from 'drizzle-orm'

import { toHistoryItem } from './toHistoryItem'
import type { AddToHistoryInput, BibleHistoryItem } from './types'
import { getDatabase } from '../../db'
import { bibleHistory } from '../../db/schema'
import { createLogger } from '../../utils/logger'

const logger = createLogger('bible-history')

/**
 * Adds a verse shown to the Bible history. One already there gets today's
 * date instead, with the words and ids it has now: rows are kept for years,
 * and a Bible installed again gives its verses other ids. So a verse is known
 * by its translation and place, never by them.
 */
export function addToHistory(
  input: AddToHistoryInput,
): { data: BibleHistoryItem } | { error: string } {
  try {
    logger.debug(`Adding verse to history: ${input.reference}`)

    const shown = {
      verseId: input.verseId,
      reference: input.reference,
      text: input.text,
      translationAbbreviation: input.translationAbbreviation,
      bookName: input.bookName,
      translationId: input.translationId,
      bookId: input.bookId,
      chapter: input.chapter,
      verse: input.verse,
    }
    // Takes its turn to write first: old verses may be coming in right now
    // (scripts/restore-bible-history.ts), this one among them.
    const saved = getDatabase().transaction(
      (tx) => {
        const known = tx
          .select({ id: bibleHistory.id })
          .from(bibleHistory)
          .where(
            and(
              eq(bibleHistory.chapter, input.chapter),
              eq(bibleHistory.verse, input.verse),
              eq(bibleHistory.bookName, input.bookName),
              eq(
                bibleHistory.translationAbbreviation,
                input.translationAbbreviation,
              ),
            ),
          )
          .get()
        if (!known) {
          return tx.insert(bibleHistory).values(shown).returning().get()
        }
        return tx
          .update(bibleHistory)
          .set({ ...shown, createdAt: sql`(unixepoch())` })
          .where(eq(bibleHistory.id, known.id))
          .returning()
          .get()
      },
      { behavior: 'immediate' },
    )

    logger.debug(`Verse saved in history: ${saved.id}`)
    return { data: toHistoryItem(saved) }
  } catch (error) {
    logger.error(`Failed to add to history: ${error}`)
    return { error: String(error) }
  }
}
