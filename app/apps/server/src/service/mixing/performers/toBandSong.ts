import { parseTempo } from './parseTempo'
import type { BandSong } from './types'
import type { mixingBandSongs } from '../../../db/schema/mixing-performers'
import { getSongById } from '../../songs/songs'

/** A band song as the band plays it: a library song's title, key and tempo come from the library. */
export function toBandSong(row: typeof mixingBandSongs.$inferSelect): BandSong {
  const song = row.songId === null ? null : getSongById(row.songId)
  return {
    id: row.id,
    bandId: row.bandId,
    songId: row.songId,
    name: song?.title ?? row.name ?? row.id,
    key: song ? song.keyLine : row.songKey,
    tempoBpm: song ? parseTempo(song.tempo) : row.tempoBpm,
    target: JSON.parse(row.target),
  }
}
