import type { LackingEntry } from '../types'

/** A book or a theme of a catalogue, or neither ('other'), and its songs. */
export interface Collection {
  key: string
  kind: 'book' | 'theme' | 'other'
  /** As the source names it ('' for 'other'). */
  name: string
  count: number
}

const KIND_ORDER = { book: 0, theme: 1, other: 2 }

/** The collection a song is in: its book, else its theme. */
export function collectionKey({ book, theme }: LackingEntry): string {
  if (book) return `book:${book}`
  return theme ? `theme:${theme}` : 'other'
}

/** The songs' collections: the books, the themes, then the rest, in the source's order. */
export function listCollections(entries: LackingEntry[]): Collection[] {
  const byKey = new Map<string, Collection>()
  for (const entry of entries) {
    const key = collectionKey(entry)
    const known = byKey.get(key)
    if (known) {
      known.count++
      continue
    }
    const { book, theme } = entry
    byKey.set(key, {
      key,
      kind: book ? 'book' : theme ? 'theme' : 'other',
      name: book ?? theme ?? '',
      count: 1,
    })
  }
  return [...byKey.values()].sort(
    (a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind],
  )
}
