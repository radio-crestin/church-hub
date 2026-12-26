import { getRawDatabase } from '../../../db'
import { saveInBackground } from '../../../db/writeTurns'
import { yieldToRequests } from '../../../utils/requestPriority'
import { unindexVerses } from '../text-search/unindexVerses'
import { deleteTranslation } from '../translations'
import type { OperationResult } from '../types'

/** Verses deleted per transaction: a few milliseconds, even on a phone. */
const VERSES_PER_SLICE = 2000

/**
 * Deletes a translation like `deleteTranslation`, its verses (and their
 * search index) a slice at a time, letting the work waiting run between
 * slices: a browser's server dropping a Bible seed cut short held its live
 * sync up for seconds deleting 30,000 verses at once.
 */
export async function deleteTranslationInSlices(
  id: number,
): Promise<OperationResult> {
  const slice = `SELECT id FROM bible_verses WHERE translation_id = ? ORDER BY id LIMIT ${VERSES_PER_SLICE}`
  const deleteSlice = () => {
    const db = getRawDatabase()
    return db.transaction(() => {
      unindexVerses(slice, [id])
      return db.run(`DELETE FROM bible_verses WHERE id IN (${slice})`, [id])
        .changes
    })()
  }
  while ((await saveInBackground(deleteSlice)) > 0) await yieldToRequests()
  // Its books and the translation itself are a moment's work.
  return saveInBackground(() => deleteTranslation(id))
}
