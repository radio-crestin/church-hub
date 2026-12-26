import { fillBible } from './fillBible'
import { fillSongLibrary } from './fillSongLibrary'
import type { StartMessage } from './protocol'
import { showLibraryProgress } from './showLibraryProgress'
import { retryDelay } from '../../../../../server/src/service/backend'
import { getCloudIdentity } from '../../../../../server/src/service/sync/cloud/cloudIdentityStore'
import { runCloudSyncCycle } from '../../../../../server/src/service/sync/cloud/runCloudSyncCycle'
import { setLibraryLoading } from '../../../../../server/src/service/sync/libraryLoading'
import { createLogger } from '../../../../../server/src/utils/logger'

const logger = createLogger('browser-server')

/** A first sync that failed (offline) is tried again after 5 s, 10 s … 1 min. */
const RETRY = { firstMs: 5_000, maxMs: 60_000 }

/** The next try, after as many failures: at once when the internet is back. */
const untilNextTry = (failures: number) =>
  new Promise<void>((resolve) => {
    const tryNow = () => {
      clearTimeout(timer)
      removeEventListener('online', tryNow)
      resolve()
    }
    const timer = setTimeout(tryNow, retryDelay(failures, RETRY))
    addEventListener('online', tryNow)
  })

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
  // Its Bible comes after it: none yet, but on its way (fillBible).
  setLibraryLoading({ church: true, bible: true })
  const stopProgress = showLibraryProgress()
  try {
    await syncUntilRead()
  } finally {
    stopProgress()
  }
  setLibraryLoading({ church: false, isStuck: false })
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
    setLibraryLoading({ isStuck: true })
    await untilNextTry(failures)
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
  for (let failures = 1; !stopped; failures++) {
    if (await fillBible(start.mode === 'church', () => stopped)) return
    await untilNextTry(failures)
  }
}
