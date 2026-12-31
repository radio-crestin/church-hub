import type { BibleHistoryItem } from './types'
import type { bibleHistory } from '../../db/schema'

/** A saved row as the API answers it. */
export function toHistoryItem(
  record: typeof bibleHistory.$inferSelect,
): BibleHistoryItem {
  return { ...record, createdAt: record.createdAt.getTime() }
}
