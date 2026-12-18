import { bandSongWhere } from './bandSongWhere'
import { deletedBandSongs } from './deletedBandSongs'
import { requireBandSong } from './requireBandSong'
import { songKey } from './songKey'
import { takeBandSettings } from './takeBandSettings'
import { getDatabase } from '../../../db'
import { mixingBandSongs } from '../../../db/schema/mixing-performers'
import { emitMixingEvent } from '../mixingEvents'
import { takeBandSongNotes } from '../notes/takeBandSongNotes'
import { takeSongSingerChanges } from '../stage/takeSongSingerChanges'

/**
 * Takes a song off a band, with the band's sound notes about it, the channel
 * settings saved for it and the stages' singer changes for it (the library
 * song stays). All of it is kept a while, so restoreBandSong puts it back whole.
 */
export function removeBandSong(
  bandId: string,
  song: string | number,
): { removed: string } {
  const found = requireBandSong(bandId, song)
  const key = songKey(bandId, found.id)
  const [row] = getDatabase()
    .delete(mixingBandSongs)
    .where(bandSongWhere(bandId, found.id))
    .returning()
    .all()
  deletedBandSongs.keep({
    id: key,
    row: row as typeof mixingBandSongs.$inferSelect,
    notes: takeBandSongNotes(bandId, found),
    settings: takeBandSettings(bandId, found.id),
    singerChanges: takeSongSingerChanges((s) => s === key),
  })
  emitMixingEvent({ type: 'performers' })
  return { removed: key }
}
