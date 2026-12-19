import { eq } from 'drizzle-orm'

import { getDatabase } from '../../db'
import { chordVersions } from '../../db/schema'

/** Deletes a version; whoever had it picked is back on the default chords. */
export function deleteChordVersion(versionId: number): void {
  getDatabase()
    .delete(chordVersions)
    .where(eq(chordVersions.id, versionId))
    .run()
}
