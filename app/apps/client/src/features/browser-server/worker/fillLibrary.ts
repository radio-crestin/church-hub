import type { StartMessage } from './protocol'
import { loadFixtures, unloadFixtures } from './shims/readFixtureFile'
import { getRawDatabase } from '../../../../../server/src/db'
import { seedBibleTopics } from '../../../../../server/src/db/migrations/seed-bible-topics'
import {
  seedBibleTranslationsInSlices,
  unfinishedBibleIds,
} from '../../../../../server/src/db/migrations/seed-bibles'
import { retryDelay } from '../../../../../server/src/service/backend'
import { deleteTranslation } from '../../../../../server/src/service/bible'
import { resetVerseSearchState } from '../../../../../server/src/service/bible/text-search/verseSearchState'
import { getCloudIdentity } from '../../../../../server/src/service/sync/cloud/cloudIdentityStore'
import { runCloudSyncCycle } from '../../../../../server/src/service/sync/cloud/runCloudSyncCycle'
import { setLibraryLoading } from '../../../../../server/src/service/sync/libraryLoading'
import { createLogger } from '../../../../../server/src/utils/logger'
import { broadcastSyncApplied } from '../../../../../server/src/websocket'

const logger = createLogger('browser-server')

/** The Bibles every database starts with: not synced, the PC's own seed. */
export const BIBLE_FIXTURES = [
  'default-bibles.json',
  'default-bible-topics.json',
]

/**
 * How often the pages read again what a first sync committed so far: its
 * slices go in as they come, and the lists fill in with them (saying more
 * are on their way) instead of all at the end.
 */
const SHOW_PROGRESS_MS = 4_000

/** A first sync that failed (offline) is tried again after 5 s, 10 s … 1 min. */
const RETRY = { firstMs: 5_000, maxMs: 60_000 }

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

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
  const progress = setInterval(() => broadcastSyncApplied(0), SHOW_PROGRESS_MS)
  try {
    await syncUntilRead()
  } finally {
    clearInterval(progress)
  }
  setLibraryLoading({ church: false })
}

async function syncUntilRead(): Promise<void> {
  for (let failures = 0; ; ) {
    const result = await runCloudSyncCycle({ waitsItsTurn: true })
    if (await hasReadChurch()) break
    failures++
    logger.warning(
      `The church's first sync failed (${result.error ?? 'nothing read'}): trying again`,
    )
    await wait(retryDelay(failures, RETRY))
  }
}

/** True when the database has a whole Bible (a seed cut short is dropped). */
function hasBible(): boolean {
  const db = getRawDatabase()
  for (const id of unfinishedBibleIds(db)) deleteTranslation(id)
  const row = db
    .query<{ count: number }, []>(
      'SELECT COUNT(*) AS count FROM bible_translations',
    )
    .get()
  return (row?.count ?? 0) > 0
}

/** The Bibles a database starts with, downloaded and seeded behind the pages. */
async function seedBible(): Promise<void> {
  setLibraryLoading({ bible: true })
  try {
    await loadFixtures(BIBLE_FIXTURES)
    await seedBibleTranslationsInSlices(getRawDatabase())
    seedBibleTopics(getRawDatabase())
    resetVerseSearchState()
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
 * it all before): a church's library on its first sync, then the Bible.
 * Both go in slices that let the page's requests first (requestPriority);
 * the pages hear what is still loading (library_loading) and refresh once
 * it arrived.
 */
export async function fillLibrary(start: StartMessage): Promise<void> {
  if (start.mode === 'church' && !(await hasReadChurch())) {
    await readChurchLibrary()
  }
  if (!hasBible()) await seedBible()
}
