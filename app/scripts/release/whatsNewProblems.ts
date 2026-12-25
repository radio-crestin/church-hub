import { existsSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

import {
  captionsOf,
  LANGUAGES,
  MADE_FROM_FILE,
  RELEASE_FILES,
} from '../../apps/client/scripts/whats-new/videoFiles'
import { videosDir } from '../../apps/client/scripts/whats-new/videosDir'
import type { WrittenNotes } from '../../apps/client/src/features/release-notes/types'
import { WRITTEN_NOTES_FILE } from '../written-notes-file'

const MAX_HIGHLIGHTS = 6

/** Both lists written: the ones Settings > About and the updates page show. */
export const areNotesWritten = (notes: WrittenNotes | undefined) =>
  !!notes &&
  LANGUAGES.every(
    (language) =>
      notes[language].features.length + notes[language].bugFixes.length > 0,
  )

/** Why the "What's new" window has nothing to show for a version, if so. */
function highlightsProblem(notes: WrittenNotes): string | null {
  const [en = 0, ro = 0] = LANGUAGES.map(
    (language) => notes[language].highlights?.length,
  )
  const file = relative(process.cwd(), WRITTEN_NOTES_FILE)
  if (!en || en > MAX_HIGHLIGHTS)
    return `it needs 1 to ${MAX_HIGHLIGHTS} highlights in ${file}, for the "What's new" window`
  if (en !== ro)
    return `${file} has ${en} highlights in English and ${ro} in Romanian`
  return null
}

/** Why its two videos can't go out, if so: not made here, or made of older words. */
function videosProblem(version: string, notes: WrittenNotes): string | null {
  const dir = videosDir(version)
  const makeThem = `run in app/: bun apps/client/scripts/whats-new/make-videos.ts ${version}`
  const isMade = [...RELEASE_FILES, MADE_FROM_FILE].every((name) =>
    existsSync(join(dir, name)),
  )
  if (!isMade || LANGUAGES.some((language) => !notes[language].videoSeconds))
    return `its videos are not made on this computer (${dir}): ${makeThem}`
  if (readFileSync(join(dir, MADE_FROM_FILE), 'utf8') !== captionsOf(notes))
    return `its videos show older highlights than the notes: ${makeThem}`
  return null
}

/** What a version's "What's new" window still lacks; null when it is ready. */
export const whatsNewProblem = (version: string, notes: WrittenNotes) =>
  highlightsProblem(notes) ?? videosProblem(version, notes)
