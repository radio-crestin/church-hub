import { eq } from 'drizzle-orm'

import { parseVersionSlides } from './parseVersionSlides'
import type { ChordVersionSlide } from './types'
import { getDatabase } from '../../db'
import { chordVersions } from '../../db/schema'

/** A version's stored slides, or null when there is no such version. */
export function getChordVersionSlides(
  versionId: number,
): ChordVersionSlide[] | null {
  const row = getDatabase()
    .select({ slides: chordVersions.slides })
    .from(chordVersions)
    .where(eq(chordVersions.id, versionId))
    .get()
  return row ? parseVersionSlides(row.slides) : null
}
