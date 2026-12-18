import type { Band } from '../types'

/** "<bandId>/<bandSongId>": how a saved sound names its song. */
export const songRef = (bandId: string, songId: string) => `${bandId}/${songId}`

/** Every song of these bands, as a select's options, the band named after the song. */
export function songOptions(bands: Band[]): { value: string; label: string }[] {
  return bands.flatMap((band) =>
    band.songs.map((song) => ({
      value: songRef(band.id, song.id),
      label: `${song.name} · ${band.name}`,
    })),
  )
}
