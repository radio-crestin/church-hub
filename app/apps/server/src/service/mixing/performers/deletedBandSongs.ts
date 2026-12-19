import type { PerformerSettingsRow } from './takeBandSettings'
import type { mixingBandSongs } from '../../../db/schema/mixing-performers'
import { DeletedRows } from '../deletedRows'
import type { SoundNoteRow } from '../notes/takeBandSongNotes'
import type { RoomSingerChanges } from '../stage/takeSongSingerChanges'

/** A band song taken off its band moments ago, with what went with it. */
export interface RemovedBandSong {
  /** "<bandId>/<bandSongId>" (songKey). */
  id: string
  row: typeof mixingBandSongs.$inferSelect
  notes: SoundNoteRow[]
  settings: PerformerSettingsRow[]
  singerChanges: RoomSingerChanges[]
}

/** Band songs removed moments ago, for their Undo (restoreBandSong). */
export const deletedBandSongs = new DeletedRows<RemovedBandSong>()
