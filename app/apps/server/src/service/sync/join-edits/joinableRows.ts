import type { SyncEntityType } from '../../../db/schema/sync'
import type { LibraryScheduleItem } from '../types'

/** How a kind of row is joined when two devices changed it (joinEdits). */
export interface JoinableRow {
  /** The fields someone edits, each joined as one part. */
  fields: readonly string[]
  /** Its lists of names (a song's tags), joined name by name. */
  sets: readonly string[]
  /** Its list of parts (verses, items), joined part by part. */
  list: string
  /** What names a part of the list, on any device. */
  nameOf: (item: object) => string | null
  /** How often and when it was shown: the most, and the last. */
  usage: readonly string[]
}

/** The song or program an item plays; a slide is only what it says. */
export function playedBy(item: object): string | null {
  const { itemType, songUuid, childScheduleUuid } = item as LibraryScheduleItem
  const played = songUuid ?? childScheduleUuid
  return played ? `${itemType}:${played}` : null
}

/** The rows people write together: everything else is newest wins. */
export const JOINABLE_ROWS: Partial<Record<SyncEntityType, JoinableRow>> = {
  song: {
    fields: [
      'title',
      'categoryUuid',
      'groupUuid',
      'sourceFilename',
      'author',
      'copyright',
      'ccli',
      'tempo',
      'timeSignature',
      'theme',
      'altTheme',
      'hymnNumber',
      'keyLine',
      'presentationOrder',
      'alternateTitles',
      'background',
    ],
    sets: ['tagUuids'],
    list: 'slides',
    nameOf: () => null,
    usage: ['presentationCount', 'lastPresentedAt', 'lastManualEdit'],
  },
  schedule: {
    fields: ['title', 'description', 'playback'],
    sets: [],
    list: 'items',
    nameOf: playedBy,
    usage: [],
  },
}

/** What people wrote in a row: all a version of it holds. */
export function writtenFields(
  { fields, sets, list }: JoinableRow,
  row: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    [...fields, ...sets, list].map((field) => [field, row[field] ?? null]),
  )
}

/** Whether a row (its `entityType:uuid`) is of a kind edits are joined in. */
export function isJoinable(key: string): boolean {
  return key.slice(0, key.indexOf(':')) in JOINABLE_ROWS
}
