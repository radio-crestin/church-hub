import type { LibrarySongInput } from '@church-hub/song-formats'

import type { LibraryShare } from './types'
import { getRawDatabase } from '../../../db'
import { readCategorySongs } from '../bundle/readCategorySongs'
import { songToOpenSong } from '../bundle/songToOpenSong'

/** Songs read from the database at a time; the event loop gets a turn between. */
const PAGE_SIZE = 500

const nextTurn = () => new Promise<void>((resolve) => setImmediate(resolve))

/**
 * The ids of the songs a share publishes, each once: its categories' songs
 * (every song for the whole library), then the songs picked one by one.
 */
function shareSongIds(share: LibraryShare): number[] {
  const db = getRawDatabase()
  if (!share.categoryIds) {
    return db
      .query<{ id: number }, []>('SELECT id FROM songs ORDER BY id')
      .all()
      .map((row) => row.id)
  }
  const inCategories = db
    .query<{ id: number }, [string]>(
      `SELECT id FROM songs
        WHERE category_id IN (SELECT value FROM json_each(?)) ORDER BY id`,
    )
    .all(JSON.stringify(share.categoryIds))
    .map((row) => row.id)
  return [...new Set([...inCategories, ...share.songIds])]
}

/**
 * The songs a share publishes, each once, as its OpenSong file and lyrics,
 * read a page at a time: a whole library is never held twice, and the app
 * keeps answering while it is read.
 */
export async function* readShareSongs(
  share: LibraryShare,
): AsyncGenerator<LibrarySongInput> {
  const ids = shareSongIds(share)
  for (let i = 0; i < ids.length; i += PAGE_SIZE) {
    await nextTurn()
    for (const song of readCategorySongs({
      songIds: ids.slice(i, i + PAGE_SIZE),
    })) {
      yield {
        id: song.uuid || `song-${song.id}`,
        title: song.title,
        xml: songToOpenSong(song),
        lyrics: song.slides.map((slide) => slide.content),
      }
    }
  }
}
