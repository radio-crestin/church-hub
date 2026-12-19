import { and, eq } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { mixingSoundNotes as notes } from '../../../db/schema/mixing-sound-notes'

/** A band's notes about a library song move to its sound-only copy (the library song is being deleted). */
export function moveBandSongNotes(
  bandId: string,
  songId: number,
  bandSongId: string,
): void {
  getDatabase()
    .update(notes)
    .set({ songId: null, bandSongId })
    .where(and(eq(notes.bandId, bandId), eq(notes.songId, songId)))
    .run()
}
