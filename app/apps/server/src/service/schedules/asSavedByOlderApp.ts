import { biblePassageToVerseteTineriEntry } from './biblePassageToVerseteTineriEntry'
import { formatEntryReference } from './formatEntryReference'
import type {
  ReplaceItemInput,
  ReplaceScheduleItemsInput,
} from './replaceScheduleItems'
import type { ScheduleItem } from './types'
import { toPlainText } from '../../utils/toPlainText'

/** A slide's words, spaces aside: an older app writes one for every tag. */
const words = (html: string | null | undefined): string =>
  toPlainText(html ?? '').replace(/\s+/g, '')

const versesLine = (readings: { personName?: string; reference: string }[]) =>
  `verses ${readings.map((r) => `${r.personName ?? ''} ${r.reference}`).join(', ')}`

/** What tells an entry in an older app's text; null for one its text leaves out. */
function shownAs(item: ScheduleItem): string | null {
  if (item.itemType === 'song') return `song ${item.songId}`
  if (item.itemType === 'bible_passage') {
    const reference = item.biblePassageReference ?? ''
    return versesLine([{ reference: reference.replace(/\s*-\s*[A-Z]+$/, '') }])
  }
  if (item.itemType !== 'slide' || item.slideType === 'blank') return null
  if (item.slideType === 'scene') return `scene ${item.obsSceneName}`
  if (item.verseteTineriEntries.length > 0) {
    return versesLine(item.verseteTineriEntries)
  }
  const text = words(item.slideContent)
  return text ? `slide ${text}` : null
}

function savedAs(item: ReplaceItemInput): string | null {
  if (item.songId) return `song ${item.songId}`
  if (item.slideType === 'scene') return `scene ${item.obsSceneName}`
  const readings =
    item.verseteTineriEntries ??
    (item.biblePassage && [biblePassageToVerseteTineriEntry(item.biblePassage)])
  if (readings) {
    return versesLine(
      readings.map((reading) => ({
        personName: reading.personName,
        reference: formatEntryReference(reading),
      })),
    )
  }
  return item.slideContent ? `slide ${words(item.slideContent)}` : null
}

/**
 * "Edit as text" saved by an app from before v0.1.131, a phone that isn't
 * updated yet: it names no entry it keeps, and its text has no line for a
 * blank screen, a video or music, nor for a note. An entry it sends as it was
 * is that same entry, and one it couldn't show stays.
 */
export function asSavedByOlderApp(
  input: ReplaceScheduleItemsInput,
  current: ScheduleItem[],
): ReplaceScheduleItemsInput {
  const shown = current.flatMap((item) => {
    const line = shownAs(item)
    return line === null ? [] : { id: item.id, line }
  })
  const left = [...shown]
  const items = input.items.map((item) => {
    if (item.keepItemId != null) return item
    const line = savedAs(item)
    const at = left.findIndex((entry) => entry.line === line)
    return at < 0 ? item : { ...item, keepItemId: left.splice(at, 1)[0]?.id }
  })
  return { ...input, items, openedItemIds: shown.map(({ id }) => id) }
}
