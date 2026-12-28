import { getRawDatabase } from '../../db'

export interface LastSongShown {
  id: number
  title: string
}

/**
 * The song shown last on the screens, whatever the song list leaves out (a
 * hidden category) and whether or not its count was reset since.
 */
export function getLastSongShown(): LastSongShown | null {
  return getRawDatabase()
    .query<LastSongShown, []>(
      `SELECT id, title FROM songs WHERE last_presented_at IS NOT NULL
       ORDER BY last_presented_at DESC LIMIT 1`,
    )
    .get()
}
