import { and, eq } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { mixingSoundNotes as notes } from '../../../db/schema/mixing-sound-notes'
import { emitMixingEvent } from '../mixingEvents'

/** Deletes a band's notes about one of its songs (a song taken off the band); the library song's own notes stay. */
export function deleteBandSongNotes(
  bandId: string,
  song: { id: string; songId: number | null },
): void {
  getDatabase()
    .delete(notes)
    .where(
      and(
        eq(notes.bandId, bandId),
        song.songId === null
          ? eq(notes.bandSongId, song.id)
          : eq(notes.songId, song.songId),
      ),
    )
    .run()
  emitMixingEvent({ type: 'notes' })
}
