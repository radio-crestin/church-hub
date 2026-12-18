import { liveRun } from './syncState'
import { MixingConflictError } from '../../console/mixingErrors'

let starting = false

/**
 * A camera sync test holds OBS now: it is setting up its scene, or it runs
 * and hasn't put OBS back yet. Livestream's scene follow and automation leave
 * OBS alone meanwhile; once OBS is back, announceProgramScene catches up.
 */
export function isSyncTestRunning(): boolean {
  return starting || Boolean(liveRun()?.restore)
}

/**
 * Holds OBS while a test sets itself up, before its scene goes on program,
 * so nothing follows the test scene. One start at a time.
 */
export async function whileStarting<T>(start: () => Promise<T>): Promise<T> {
  if (starting) {
    throw new MixingConflictError('A sync test is starting: wait for it.')
  }
  starting = true
  try {
    return await start()
  } finally {
    starting = false
  }
}
