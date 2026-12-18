import { deletedBandSongs } from './deletedBandSongs'
import { insertPerformerSettingsRows } from './insertPerformerSettingsRows'
import { requireBand } from './requireBand'
import { requireBandSong } from './requireBandSong'
import { songKey } from './songKey'
import type { BandSong } from './types'
import { getDatabase } from '../../../db'
import { mixingBandSongs } from '../../../db/schema/mixing-performers'
import {
  MixingConflictError,
  MixingNotFoundError,
} from '../console/mixingErrors'
import { emitMixingEvent } from '../mixingEvents'
import { insertSoundNoteRows } from '../notes/insertSoundNoteRows'
import { putBackSingerChanges } from '../stage/putBackSingerChanges'

/**
 * A removed band song's Undo: puts it back as it was (its id, link, key,
 * tempo and target), with its sound notes, saved settings and singer
 * changes. MixingNotFoundError when it was removed too long ago;
 * MixingConflictError when the band has a song by that id or library song again.
 */
export function restoreBandSong(bandId: string, bandSongId: string): BandSong {
  const band = requireBand(bandId)
  const removed = deletedBandSongs.take(songKey(bandId, bandSongId))
  if (!removed)
    throw new MixingNotFoundError(
      'It was removed too long ago to bring back: add the song again',
    )
  const { row } = removed
  if (
    band.songs.some(
      (s) =>
        s.id === row.id || (row.songId !== null && s.songId === row.songId),
    )
  )
    throw new MixingConflictError(
      `${band.name} has this song again: remove that one first`,
    )
  getDatabase().insert(mixingBandSongs).values(row).run()
  insertSoundNoteRows(removed.notes)
  insertPerformerSettingsRows(removed.settings)
  putBackSingerChanges(removed.singerChanges)
  emitMixingEvent({ type: 'performers' })
  return requireBandSong(bandId, row.id)
}
