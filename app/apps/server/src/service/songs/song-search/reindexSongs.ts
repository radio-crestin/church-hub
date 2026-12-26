import { SONGS_FTS_TABLE } from './fetchSongCandidates'
import { getRawDatabase } from '../../../db'
import { createFtsTables } from '../../../db/fts'
import { createLogger } from '../../../utils/logger'
import type { HeavyWork } from '../../heavy-work/types'
import { writeSongsSearchIndex } from '../search'

const logger = createLogger('song-search')

/** Songs indexed in one write: well under a tenth of a second. */
const SONGS_PER_WRITE = 200

/** Indexes the songs after this id; the last one's id, or null when none is left. */
function indexSongsAfter(id: number): number | null {
  const ids = getRawDatabase()
    .query<{ id: number }, [number, number]>(
      'SELECT id FROM songs WHERE id > ? ORDER BY id LIMIT ?',
    )
    .all(id, SONGS_PER_WRITE)
    .map((song) => song.id)
  writeSongsSearchIndex(ids)
  return ids.at(-1) ?? null
}

/** Each song's row in place, then the rows of songs that are gone. */
async function indexAll(work: HeavyWork, attempt: string): Promise<void> {
  for (let last: number | null = 0; last !== null; ) {
    const after: number = last
    last = await work.once(`${attempt}-${after}`, () => indexSongsAfter(after))
  }
  await work.write(() =>
    getRawDatabase().run(
      `DELETE FROM ${SONGS_FTS_TABLE} WHERE rowid NOT IN (SELECT id FROM songs)`,
    ),
  )
}

/** Writes the whole song index again, or a new one when it is broken. */
export async function reindexSongs(work: HeavyWork): Promise<void> {
  try {
    await indexAll(work, 'songs')
  } catch (error) {
    logger.error(`Broken song index, made anew: ${error}`)
    await work.write(() => {
      getRawDatabase().run(`DROP TABLE IF EXISTS ${SONGS_FTS_TABLE}`)
      createFtsTables()
    })
    await indexAll(work, 'songs-anew')
  }
}
