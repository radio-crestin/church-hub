import { getSongById } from '../../songs/songs'
import { MixingInputError } from '../console/mixingErrors'

/** A Church Hub song by its id: its id and title. */
export function requireSong(songId: number): { id: number; title: string } {
  const song = getSongById(songId)
  if (!song) throw new MixingInputError(`No song ${songId} in Church Hub`)
  return { id: song.id, title: song.title }
}
