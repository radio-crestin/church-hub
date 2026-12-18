import { bandSongWhere } from './bandSongWhere'
import { requireBandSong } from './requireBandSong'
import { songKey } from './songKey'
import { getDatabase } from '../../../db'
import { mixingBandSongs } from '../../../db/schema/mixing-performers'
import { emitMixingEvent } from '../mixingEvents'
import { deleteBandSongNotes } from '../notes/deleteBandSongNotes'

/** Takes a song off a band, with the sound notes about it in that band (the library song stays). */
export function removeBandSong(
  bandId: string,
  song: string | number,
): { removed: string } {
  const found = requireBandSong(bandId, song)
  getDatabase()
    .delete(mixingBandSongs)
    .where(bandSongWhere(bandId, found.id))
    .run()
  deleteBandSongNotes(bandId, found)
  emitMixingEvent({ type: 'performers' })
  return { removed: songKey(bandId, found.id) }
}
