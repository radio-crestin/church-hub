import { liveRun } from './syncState'

/**
 * A camera sync test holds OBS now (its scene on program, its recording):
 * Livestream's scene follow and automation leave those changes alone.
 */
export function isSyncTestRunning(): boolean {
  return liveRun() !== null
}
