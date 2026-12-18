import { eq } from 'drizzle-orm'

import { requireBand } from './requireBand'
import { getDatabase } from '../../../db'
import {
  mixingBandMembers,
  mixingBandSongs,
  mixingBands,
} from '../../../db/schema/mixing-performers'
import { emitMixingEvent } from '../mixingEvents'
import { deleteBandNotes } from '../notes/deleteBandNotes'

/** Removes a band, its songs and the sound notes about them; its members stay, without it. */
export function removeBand(bandId: string): { removed: string } {
  requireBand(bandId)
  getDatabase().transaction((tx) => {
    tx.delete(mixingBandSongs).where(eq(mixingBandSongs.bandId, bandId)).run()
    tx.delete(mixingBandMembers)
      .where(eq(mixingBandMembers.bandId, bandId))
      .run()
    tx.delete(mixingBands).where(eq(mixingBands.id, bandId)).run()
  })
  deleteBandNotes(bandId)
  emitMixingEvent({ type: 'performers' })
  return { removed: bandId }
}
