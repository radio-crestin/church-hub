import { requireBand } from './requireBand'
import type { BandSong } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** One of a band's songs: by its band-song id ("song-12", "intro-jam") or by its Church Hub song id (12). */
export function requireBandSong(
  bandId: string,
  song: string | number,
): BandSong {
  const band = requireBand(bandId)
  const found = band.songs.find((s) =>
    typeof song === 'number' ? s.songId === song : s.id === song,
  )
  if (found) return found
  const known = band.songs.map((s) => s.id).join(', ') || '(none)'
  throw new MixingInputError(
    `Song "${song}" is not one of ${band.name}'s songs. Known: ${known}`,
  )
}
