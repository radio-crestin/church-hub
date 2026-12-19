import { eq } from 'drizzle-orm'

import { getDatabase } from '../../db'
import { chordVersions } from '../../db/schema'

/** Who owns a version and which song it is for, or null when it is gone. */
export function getChordVersionOwner(
  versionId: number,
): { ownerUserId: number; songId: number } | null {
  return (
    getDatabase()
      .select({
        ownerUserId: chordVersions.ownerUserId,
        songId: chordVersions.songId,
      })
      .from(chordVersions)
      .where(eq(chordVersions.id, versionId))
      .get() ?? null
  )
}
