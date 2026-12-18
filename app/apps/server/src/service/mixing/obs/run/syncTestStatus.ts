import { liveRun, syncState } from './syncState'
import { onMixingEvent } from '../../mixingEvents'
import type { SyncRun } from '../types'

/** The current or last test; waits up to `waitSeconds` for a running one to end (no polling: each step pings). */
export function syncTestStatus(waitSeconds = 0): Promise<SyncRun | null> {
  if (waitSeconds <= 0 || !liveRun()) return Promise.resolve(syncState().run)
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer)
      stop()
      resolve(syncState().run)
    }
    const timer = setTimeout(finish, waitSeconds * 1000)
    const stop = onMixingEvent((event) => {
      if (event.type === 'obs_sync' && !liveRun()) finish()
    })
  })
}
