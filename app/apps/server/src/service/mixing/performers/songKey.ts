/** "<bandId>/<bandSongId>": a band's song, as singer changes and saved settings name it. */
export function songKey(bandId: string, bandSongId: string): string {
  return `${bandId}/${bandSongId}`
}
