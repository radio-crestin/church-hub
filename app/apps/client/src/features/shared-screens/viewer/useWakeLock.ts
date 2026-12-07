import { useEffect } from 'react'

import { createLogger } from '~/utils/logger'

const logger = createLogger('shared-screens:wake-lock')

/**
 * Keeps a phone's screen on while `active` (a live screen is watched, not
 * touched). A phone lets the lock go when the page is hidden, so it is
 * taken again each time the page is shown.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let released = false
    const take = async () => {
      if (document.visibilityState !== 'visible' || released) return
      try {
        lock = await navigator.wakeLock.request('screen')
      } catch (error) {
        logger.debug('Wake lock refused', error)
      }
    }
    void take()
    const retake = () => void take()
    document.addEventListener('visibilitychange', retake)
    return () => {
      released = true
      document.removeEventListener('visibilitychange', retake)
      void lock?.release().catch(() => {})
    }
  }, [active])
}
