import { dirname } from 'node:path'

import { comparableTitle, readFileName } from './readFileName'
import { songbookOfFolder } from './songbookOfFolder'
import { type SongTitleIndex, titleLikeness } from './songTitleIndex'
import type { SongSuggestion } from '../types'

/** A numbered file whose name isn't at all its number's song is another one. */
const LEAST_NUMBERED_LIKENESS = 0.35

export interface UnlinkedFile {
  id: number
  path: string
  filename: string
  /** The title written in the file, when it has one. */
  title: string | null
}

/**
 * The song each file seems to play: by its number in the folder's songbook
 * ("001cart"), checked against its title when it has one, else by the title.
 * Songs a person refused for a file are left out.
 */
export function suggestSongs(
  files: readonly UnlinkedFile[],
  index: SongTitleIndex,
  rejected: ReadonlyMap<string, ReadonlySet<number>>,
): SongSuggestion[] {
  const named = files.map((file) => {
    const name = readFileName(file.filename)
    const written = file.title ? readFileName(`${file.title}.`).title : null
    return { ...file, ...name, title: name.title ?? written }
  })

  const numbersOf = new Map<string, Set<number>>()
  for (const file of named) {
    if (file.number === null) continue
    const folder = dirname(file.path)
    const numbers = numbersOf.get(folder) ?? new Set()
    numbersOf.set(folder, numbers.add(file.number))
  }
  const songbookOf = new Map(
    [...numbersOf].map(([folder, numbers]) => [
      folder,
      songbookOfFolder(folder, numbers, index.songbooks),
    ]),
  )

  return named.flatMap((file): SongSuggestion[] => {
    const refused = rejected.get(file.path)
    const numbered =
      file.number === null
        ? undefined
        : songbookOf.get(dirname(file.path))?.songsByNumber.get(file.number)
    if (
      numbered &&
      !refused?.has(numbered.id) &&
      (file.title === null ||
        titleLikeness(file.title, numbered.comparable) >=
          LEAST_NUMBERED_LIKENESS)
    ) {
      const { id, title } = numbered
      return [{ fileId: file.id, song: { id, title }, reason: 'number' }]
    }
    if (file.title === null) return []
    const found = index
      .findByTitle(comparableTitle(file.title))
      .find(({ song }) => !refused?.has(song.id))
    if (!found) return []
    const { id, title } = found.song
    return [{ fileId: file.id, song: { id, title }, reason: 'title' }]
  })
}
