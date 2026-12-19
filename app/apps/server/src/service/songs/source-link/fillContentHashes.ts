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

/**
 * Computes `content_hash` for every song that has none: the ones added or
 * whose slides changed since (a trigger clears it on every slide write).
 * A song without lyrics keeps an empty hash, so it is not read again.
 */
export function fillContentHashes(): number {
  const db = getRawDatabase()
  const page = db.query(
    `SELECT s.id AS song_id, sl.content AS content
     FROM (SELECT id FROM songs WHERE content_hash IS NULL AND id > ?
           ORDER BY id LIMIT ?) s
     LEFT JOIN song_slides sl ON sl.song_id = s.id
     ORDER BY s.id, sl.sort_order`,
  )
  const update = db.query('UPDATE songs SET content_hash = ? WHERE id = ?')
  let hashed = 0
  let lastId = 0
  for (;;) {
    const slides = page.all(lastId, SONGS_PER_PAGE) as {
      song_id: number
      content: string | null
    }[]
    const last = slides.at(-1)
    if (!last) break
    const lyrics = new Map<number, string[]>()
    for (const { song_id, content } of slides) {
      const blocks = lyrics.get(song_id) ?? []
      if (content) blocks.push(content)
      lyrics.set(song_id, blocks)
    }
    db.transaction(() => {
      for (const [id, blocks] of lyrics)
        update.run(lyricsHash(blocks) ?? '', id)
    })()
    hashed += lyrics.size
    lastId = last.song_id
  }
  if (hashed > 0) logger.debug(`Content hashes computed for ${hashed} songs`)
  return hashed
}
