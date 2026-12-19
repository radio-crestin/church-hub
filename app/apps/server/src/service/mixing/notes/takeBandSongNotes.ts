import { and, eq } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { mixingSoundNotes as notes } from '../../../db/schema/mixing-sound-notes'
import { emitMixingEvent } from '../mixingEvents'

export type SoundNoteRow = typeof notes.$inferSelect

/**
 * Deletes a band's notes about one of its songs (a song taken off the band)
 * and returns them, so its Undo can put them back; the library song's own
 * notes stay.
 */
export function takeBandSongNotes(
  bandId: string,
  song: { id: string; songId: number | null },
): SoundNoteRow[] {
  const where = and(
    eq(notes.bandId, bandId),
    song.songId === null
      ? eq(notes.bandSongId, song.id)
      : eq(notes.songId, song.songId),
  )
  const taken = getDatabase().delete(notes).where(where).returning().all()
  if (taken.length > 0) emitMixingEvent({ type: 'notes' })
  return taken
}
