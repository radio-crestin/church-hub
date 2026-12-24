import { foldForSearch } from './foldForSearch'
import type { StagingItem } from '../types'

/** Titles folded once: a keystroke searches tens of thousands. */
const folded = new Map<string, string>()

function foldTitle(title: string): string {
  let text = folded.get(title)
  if (text === undefined) {
    text = foldForSearch(title)
    folded.set(title, text)
  }
  return text
}

/** The songs whose title has the text, or whose number it is. */
export function searchSongs(
  items: StagingItem[],
  query: string,
): StagingItem[] {
  const text = foldForSearch(query.trim())
  if (!text) return items
  return items.filter(
    (item) =>
      item.hymnNumber === text ||
      foldTitle(item.draft?.title ?? item.title).includes(text),
  )
}
