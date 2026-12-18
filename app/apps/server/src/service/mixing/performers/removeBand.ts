import { eq } from 'drizzle-orm'

import { requireBand } from './requireBand'
import { takeBandSettings } from './takeBandSettings'
import { getDatabase } from '../../../db'
import {
  mixingBandMembers,
  mixingBandSongs,
  mixingBands,
} from '../../../db/schema/mixing-performers'
import { emitMixingEvent } from '../mixingEvents'
import { deleteBandNotes } from '../notes/deleteBandNotes'
import { takeSongSingerChanges } from '../stage/takeSongSingerChanges'

/**
 * Removes a band, its songs, the sound notes about them, the channel settings
 * saved for its songs and the stages' singer changes for them; its members
 * stay, without it.
 */
export function removeBand(bandId: string): { removed: string } {
  requireBand(bandId)
  getDatabase().transaction((tx) => {
    tx.delete(mixingBandSongs).where(eq(mixingBandSongs.bandId, bandId)).run()
    tx.delete(mixingBandMembers)
      .where(eq(mixingBandMembers.bandId, bandId))
      .run()
    tx.delete(mixingBands).where(eq(mixingBands.id, bandId)).run()
  })
  takeBandSettings(bandId)
  takeSongSingerChanges((song) => song.startsWith(`${bandId}/`))
  deleteBandNotes(bandId)
  emitMixingEvent({ type: 'performers' })
  return { removed: bandId }
}
