import { liveRun } from './syncState'
import { MixingConflictError } from '../../console/mixingErrors'

let starting = false
let puttingBack = false

/**
 * A camera sync test holds OBS now: it is setting up its scene, it runs, or
 * it is putting OBS back. Livestream's scene follow and automation leave OBS
 * alone meanwhile; once OBS is back, announceProgramScene catches up.
 */
export function isSyncTestRunning(): boolean {
  return starting || puttingBack || Boolean(liveRun()?.restore)
}

/** Holds OBS while a test that ended puts it back, so a new test can't start on a half-restored OBS. */
export async function whilePuttingBack<T>(
  putBack: () => Promise<T>,
): Promise<T> {
  puttingBack = true
  try {
    return await putBack()
  } finally {
    puttingBack = false
  }
}

/**
 * Holds OBS while a test sets itself up, before its scene goes on program,
 * so nothing follows the test scene. One start at a time.
 */
export async function whileStarting<T>(start: () => Promise<T>): Promise<T> {
  if (starting) {
    throw new MixingConflictError('A sync test is starting: wait for it.')
  }
  if (puttingBack) {
    throw new MixingConflictError(
      'OBS is being put back after the last sync test: try again in a moment.',
    )
  }
  starting = true
  try {
    return await start()
  } finally {
    starting = false
  }
}
