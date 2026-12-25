import { SYNC_FILTER } from '../sync/syncScene'
import type { ObsCamera } from '../types'

/** The delay on a camera from Render Delay filters of the user's own: counted in, never changed. */
export function userDelayMs({ filters }: ObsCamera): number {
  return filters
    .filter((f) => f.name !== SYNC_FILTER && f.enabled)
    .reduce((sum, f) => sum + f.delayMs, 0)
}
