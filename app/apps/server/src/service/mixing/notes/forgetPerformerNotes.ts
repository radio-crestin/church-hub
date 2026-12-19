import { and, eq, isNull } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { mixingSoundNotes as notes } from '../../../db/schema/mixing-sound-notes'
import { emitMixingEvent } from '../mixingEvents'

/**
 * A removed performer: the notes only about them go; the ones also about a
 * band, a song or a strip stay, about that. Returns how many went.
 */
export function forgetPerformerNotes(performerId: string): number {
  const db = getDatabase()
  const removed = db
    .delete(notes)
    .where(
      and(
        eq(notes.performerId, performerId),
        isNull(notes.bandId),
        isNull(notes.songId),
        isNull(notes.strip),
      ),
    )
    .returning()
    .all().length
  db.update(notes)
    .set({ performerId: null })
    .where(eq(notes.performerId, performerId))
    .run()
  emitMixingEvent({ type: 'notes' })
  return removed
}
