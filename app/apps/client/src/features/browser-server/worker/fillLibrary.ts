import { fillSongLibrary } from './fillSongLibrary'
import type { StartMessage } from './protocol'
import { loadFixtures, unloadFixtures } from './shims/readFixtureFile'
import { showLibraryProgress } from './showLibraryProgress'
import { getRawDatabase } from '../../../../../server/src/db'
import { seedBibleTopics } from '../../../../../server/src/db/migrations/seed-bible-topics'
import {
  seedBibleTranslationsInSlices,
  unfinishedBibleIds,
} from '../../../../../server/src/db/migrations/seed-bibles'
import { retryDelay } from '../../../../../server/src/service/backend'
import { deleteTranslationInSlices } from '../../../../../server/src/service/bible/delete/deleteTranslationInSlices'
import { resetVerseSearchState } from '../../../../../server/src/service/bible/text-search/verseSearchState'
import { getCloudIdentity } from '../../../../../server/src/service/sync/cloud/cloudIdentityStore'
import { runCloudSyncCycle } from '../../../../../server/src/service/sync/cloud/runCloudSyncCycle'
import { setLibraryLoading } from '../../../../../server/src/service/sync/libraryLoading'
import { createLogger } from '../../../../../server/src/utils/logger'

const logger = createLogger('browser-server')

/** The Bibles every database starts with: not synced, the PC's own seed. */
export const BIBLE_FIXTURES = [
  'default-bibles.json',
  'default-bible-topics.json',
]

/** A first sync that failed (offline) is tried again after 5 s, 10 s … 1 min. */
const RETRY = { firstMs: 5_000, maxMs: 60_000 }

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Set as the server stops (another tab takes it over): nothing more fills in here. */
let stopped = false

/** Stops filling the library: the tab taking the server over fills in the rest. */
export function stopFillingLibrary(): void {
  stopped = true
}

/** True once this database read the church's library (a first sync done). */
export async function hasReadChurch(): Promise<boolean> {
  return ((await getCloudIdentity())?.seq ?? 0) > 0
}

/**
 * The church's library, read for the first time while the pages already
 * show: tried until it arrives (offline, it waits for the network).
 */
async function readChurchLibrary(): Promise<void> {
  setLibraryLoading({ church: true })
  const stopProgress = showLibraryProgress()
  try {
    await syncUntilRead()
  } finally {
    stopProgress()
  }
  setLibraryLoading({ church: false })
}

/**
 * Syncs until the church was read: a cycle that succeeded read all there
 * is (nothing at all for a church whose first library never went up).
 */
async function syncUntilRead(): Promise<void> {
  for (let failures = 0; !stopped; ) {
    const result = await runCloudSyncCycle({ waitsItsTurn: true })
    if (result.success || (await hasReadChurch())) break
    failures++
    logger.warning(
      `The church's first sync failed (${result.error ?? 'unknown error'}): trying again`,
    )
    await wait(retryDelay(failures, RETRY))
  }
}

/** Set once this database's Bible seed finished (app_settings, not synced). */
const BIBLE_SEEDED_KEY = 'browser_bible_seeded_v1'

/**
 * True when the database's Bible still has to be seeded: never seeded yet,
 * or a seed cut short (its unfinished translations dropped first, the
 * finished ones kept). Bibles the user deleted after the seed stay deleted.
 */
async function needsBible(): Promise<boolean> {
  const db = getRawDatabase()
  const unfinished = unfinishedBibleIds(db)
  for (const id of unfinished) await deleteTranslationInSlices(id)
  if (unfinished.length > 0) return true
  const seeded = db
    .query<{ n: number }, [string]>(
      'SELECT COUNT(*) AS n FROM app_settings WHERE key = ?',
    )
    .get(BIBLE_SEEDED_KEY)?.n
  if (seeded) return false
  const translations = db
    .query<{ n: number }, []>('SELECT COUNT(*) AS n FROM bible_translations')
    .get()?.n
  // Seeded before this marker: whole, as that seed was never cut short.
  return !translations
}

function markBibleSeeded(): void {
  getRawDatabase().run(
    'INSERT OR REPLACE INTO app_settings (key, value, created_at, updated_at) VALUES (?, ?, unixepoch(), unixepoch())',
    [BIBLE_SEEDED_KEY, JSON.stringify({ success: true })],
  )
}

/** The Bibles a database starts with, downloaded and seeded behind the pages. */
async function seedBible(): Promise<void> {
  setLibraryLoading({ bible: true })
  try {
    await loadFixtures(BIBLE_FIXTURES)
    // The fixture translations missing (a seed cut short left the rest).
    await seedBibleTranslationsInSlices(getRawDatabase())
    seedBibleTopics(getRawDatabase())
    resetVerseSearchState()
    markBibleSeeded()
  } catch (error) {
    // Offline: the next start tries again.
    logger.warning(
      `The Bible could not be seeded: ${error instanceof Error ? error.message : error}`,
    )
  } finally {
    unloadFixtures()
    setLibraryLoading({ bible: false })
  }
}

/**
 * What a database fills in after its pages show (T-175's first start built
 * it all before): a church's library on its first sync, or a guest's or the
 * demo's song library past its first songs, then the Bible. They go in
 * slices that let the page's requests first (requestPriority); the pages
 * hear what is still loading (library_loading) and refresh once it arrived.
 * All but a church's library (the page's own content) download once the
 * page is on screen (`pageShown`): on a slow link they would hold its code.
 */
export async function fillLibrary(
  start: StartMessage,
  pageShown: Promise<void>,
): Promise<void> {
  if (start.mode !== 'church') await fillSongLibrary(() => stopped, pageShown)
  else if (!(await hasReadChurch())) await readChurchLibrary()
  await pageShown
  if (!stopped && (await needsBible())) await seedBible()
}
