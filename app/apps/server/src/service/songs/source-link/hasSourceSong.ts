import { getRawDatabase } from '../../../db'

/**
 * Whether the library has this source song now: linked to it, or its very
 * lyrics (`hash`, see lyricsHash). Asked right before adding it, as someone
 * may have since the check compared them.
 */
export function hasSourceSong(
  sourceId: string,
  sourceSongId: string,
  hash: string | null,
): boolean {
  return (
    getRawDatabase()
      .query(
        `SELECT 1 FROM songs WHERE source_id = ?1 AND source_song_id = ?2
         UNION ALL
         SELECT 1 FROM songs WHERE content_hash = ?3
         LIMIT 1`,
      )
      .get(sourceId, sourceSongId, hash) !== null
  )
}
