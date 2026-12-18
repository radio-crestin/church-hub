import { useEffect } from 'react'

import { createLogger } from '~/utils/logger'

const logger = createLogger('mixing:monitor')

/**
 * Keeps the screen on while `active`: asked again each time the page shows
 * (the system lets it go when the page hides), let go when `active` ends,
 * even when that comes before the request answers.
 */
export function useScreenWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let asking = false
    let done = false
    const request = () => {
      if (document.visibilityState !== 'visible' || asking) return
      if (lock && !lock.released) return
      asking = true
      navigator.wakeLock
        .request('screen')
        .then((next) => {
          if (done) void next.release()
          else lock = next
        })
        .catch((error: unknown) => logger.debug('No screen wake lock', error))
        .finally(() => {
          asking = false
        })
    }
    request()
    document.addEventListener('visibilitychange', request)
    return () => {
      done = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [active])
}
