import { lyricsHash } from './lyricsHash'
import { getRawDatabase } from '../../../db'
import { createLogger } from '../../../utils/logger'

const logger = createLogger('songs:content-hash')

/**
 * Songs hashed at a time, each page its own short transaction: a first
 * start hashes the whole library, which read every slide at once (hundreds
 * of MB) and held the write lock for all of it.
 */
const SONGS_PER_PAGE = 500

/** The lyrics of the next songs without a hash, by song id. */
function nextSongs(afterId: number): Map<number, string[]> {
  const slides = getRawDatabase()
    .query(
      `SELECT s.id AS song_id, sl.content AS content
       FROM (SELECT id FROM songs WHERE content_hash IS NULL AND id > ?
             ORDER BY id LIMIT ?) s
       LEFT JOIN song_slides sl ON sl.song_id = s.id
       ORDER BY s.id, sl.sort_order`,
    )
    .all(afterId, SONGS_PER_PAGE) as {
    song_id: number
    content: string | null
  }[]
  const lyrics = new Map<number, string[]>()
  for (const { song_id, content } of slides) {
    const blocks = lyrics.get(song_id) ?? []
    if (content) blocks.push(content)
    lyrics.set(song_id, blocks)
  }
  return lyrics
}

/** Hashes a page of songs; the last one's id, or null when none is left. */
function hashPage(afterId: number): number | null {
  const lyrics = nextSongs(afterId)
  if (lyrics.size === 0) return null
  const db = getRawDatabase()
  const update = db.query('UPDATE songs SET content_hash = ? WHERE id = ?')
  db.transaction(() => {
    for (const [id, blocks] of lyrics) update.run(lyricsHash(blocks) ?? '', id)
  }).immediate()
  logger.debug(`Content hashes computed for ${lyrics.size} songs`)
  return [...lyrics.keys()].at(-1) ?? null
}

/**
 * Computes `content_hash` for every song that has none: the ones added or
 * whose slides changed since (a trigger clears it on every slide write).
 * A song without lyrics keeps an empty hash, so it is not read again.
 */
export function fillContentHashes(): void {
  for (let last: number | null = 0; last !== null; ) last = hashPage(last)
}

/** fillContentHashes in a heavy job, each page in a turn of its own. */
export async function fillContentHashesInTurns(
  write: <T>(piece: () => T) => Promise<T>,
): Promise<void> {
  for (let last: number | null = 0; last !== null; ) {
    const after: number = last
    last = await write(() => hashPage(after))
  }
}
