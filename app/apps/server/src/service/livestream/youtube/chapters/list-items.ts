import type { ChapterEntry } from './add-presented-item'
import { formatPassageTitle } from './format-passage-title'
import type { PresentedVerse } from './presented-item'

/** Which kinds of items a list has. */
export interface ListedKinds {
  songs: boolean
  verses: boolean
}

export interface ListedItem {
  at: number
  title: string
  text: string
}

/**
 * The log's songs and verses of the chosen kinds, each once, where it was
 * first shown: a passage shown again with one more verse lists that verse.
 */
export function listItems(
  log: ChapterEntry[],
  { songs, verses }: ListedKinds,
): ListedItem[] {
  const listed = new Set<string>()
  const isNew = (key: string) => !listed.has(key) && listed.add(key)

  return log.flatMap((entry): ListedItem[] => {
    if (entry.kind === 'song' ? !songs : !verses) return []
    const { at } = entry
    if (!('verses' in entry)) {
      return isNew(entry.key)
        ? [{ at, title: entry.title, text: entry.text }]
        : []
    }

    // The new verses, in runs of one after the other: a listed one ends a run.
    const runs: PresentedVerse[][] = [[]]
    for (const verse of entry.verses) {
      if (isNew(`${entry.bookCode}:${verse.chapter}:${verse.verse}`)) {
        runs.at(-1)?.push(verse)
      } else if (runs.at(-1)?.length) {
        runs.push([])
      }
    }
    const shown = runs.filter((run) => run.length > 0)
    if (shown.length === 0) return []
    return [
      {
        at,
        title: formatPassageTitle(entry.bookName, shown),
        text: shown
          .flat()
          .map(({ verse, text }) => `${verse} ${text}`)
          .join('\n'),
      },
    ]
  })
}
