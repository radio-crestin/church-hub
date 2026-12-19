import { eq } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { mixingSoundNotes } from '../../../db/schema/mixing-sound-notes'
import { emitMixingEvent } from '../mixingEvents'

/** Deletes the sound notes about a band and its songs (a removed band). */
export function deleteBandNotes(bandId: string): void {
  getDatabase()
    .delete(mixingSoundNotes)
    .where(eq(mixingSoundNotes.bandId, bandId))
    .run()
  emitMixingEvent({ type: 'notes' })
}
