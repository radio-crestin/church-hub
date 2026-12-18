import { readFixtureLines } from './shims/readFixtureFile'
import { showLibraryProgress } from './showLibraryProgress'
import { LATER_SONGS } from './songLibraryParts'
import { getRawDatabase } from '../../../../../server/src/db'
import {
  type SongFixture,
  seedSongsInSlices,
} from '../../../../../server/src/db/migrations/seed-songs'
import { setLibraryLoading } from '../../../../../server/src/service/sync/libraryLoading'
import { createLogger } from '../../../../../server/src/utils/logger'
import { yieldToRequests } from '../../../../../server/src/utils/requestPriority'

const logger = createLogger('browser-server')

/**
 * Set on a guest's or the demo's new database, seeded with the library's
 * first songs only, until the rest is in (app_settings, not synced): a
 * start cut short streams it again, past the songs it has.
 */
const PENDING_KEY = 'browser_song_library_pending_v1'

/** Songs read before a slice of the seed goes in. */
const SONGS_PER_BATCH = 500

/** Marks a new database's song library as still to come. */
export function markSongLibraryPending(): void {
  getRawDatabase().run(
    'INSERT OR REPLACE INTO app_settings (key, value, created_at, updated_at) VALUES (?, ?, unixepoch(), unixepoch())',
    [PENDING_KEY, JSON.stringify({ pending: true })],
  )
}

function songLibraryPending(): boolean {
  return Boolean(
    getRawDatabase()
      .query<{ n: number }, [string]>(
        'SELECT COUNT(*) AS n FROM app_settings WHERE key = ?',
      )
      .get(PENDING_KEY)?.n,
  )
}

type LibraryWrite = <T>(write: () => Promise<T>) => Promise<T>

/** How the later songs are written: on the database as it is, unless set. */
let writeLibrary: LibraryWrite = (write) => write()

/** Sets how the later songs are written (bootBrowserServer: in memory). */
export function setSongLibraryWrite(write: LibraryWrite): void {
  writeLibrary = write
}

/** Streams the later songs in, seeded and indexed as they arrive; false once stopped. */
async function streamLaterSongs(stopped: () => boolean): Promise<boolean> {
  for await (const songs of readFixtureLines<SongFixture>(
    LATER_SONGS,
    SONGS_PER_BATCH,
  )) {
    if (stopped()) return false
    // Downloaded ahead, a batch is read at once: the page's requests first.
    await yieldToRequests()
    await seedSongsInSlices(getRawDatabase(), songs)
  }
  return true
}

/**
 * The Church Hub song library past its first songs, for a guest's or the
 * demo's database that still waits for it: downloaded, seeded and indexed
 * for search behind the pages, in title order, so a songs list and search
 * cover more of it with each slice, once the page is on screen (its own
 * code first on a slow link). The pages hear it is loading (songs) and
 * read their first page again as it fills in. Offline, or stopped
 * (another tab takes the server over), the next start goes on with it.
 */
export async function fillSongLibrary(
  stopped: () => boolean,
  pageShown: Promise<void>,
): Promise<void> {
  if (!songLibraryPending()) return
  // Until then the pages say nothing is loading (no spinner turning) and
  // read nothing again.
  await pageShown
  setLibraryLoading({ songs: true })
  const stopProgress = showLibraryProgress()
  try {
    const start = performance.now()
    if (await writeLibrary(() => streamLaterSongs(stopped))) {
      getRawDatabase().run('DELETE FROM app_settings WHERE key = ?', [
        PENDING_KEY,
      ])
      logger.info(
        `The song library is in, in ${Math.round(performance.now() - start)} ms`,
      )
    }
  } catch (error) {
    logger.warning(
      `The song library could not be loaded: ${error instanceof Error ? error.message : error}`,
    )
  } finally {
    stopProgress()
    setLibraryLoading({ songs: false })
  }
}
