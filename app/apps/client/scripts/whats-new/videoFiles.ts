import type { WrittenNotes } from '../../src/features/release-notes/types'

export const LANGUAGES = ['en', 'ro'] as const

/** What a release carries for the "What's new" window (server service/whats-new). */
export const RELEASE_FILES = LANGUAGES.flatMap((language) => [
  `whats-new-${language}.mp4`,
  `whats-new-${language}.jpg`,
])

/** The captions the videos were made with, kept beside them. */
export const MADE_FROM_FILE = 'made-from.json'

/** The words a version's videos show, as one text to compare. */
export const captionsOf = (notes: WrittenNotes) =>
  JSON.stringify(LANGUAGES.map((language) => notes[language].highlights))
