import { isMobile } from '~/config'
import { SLEEP_AFTER_MS } from './sleepAfterMs'

interface PhoneSleepHandlers {
  /** The app has been in the background for SLEEP_AFTER_MS. */
  sleep: () => void
  /** Shown again after it slept. */
  wake: () => void
}

/**
 * The phone app in the background: an Android WebView keeps running its
 * timers, sockets and WebRTC there, an iOS one is frozen soon after. Past
 * SLEEP_AFTER_MS hidden, `sleep` lets go of the computer (nobody sees the
 * app); shown again, `wake` connects at once. Nothing on the desktop or the
 * web app, whose hidden windows may still be on a screen or captured.
 * Returns the function that stops watching.
 */
export function onPhoneSleep({ sleep, wake }: PhoneSleepHandlers): () => void {
  if (!isMobile()) return () => {}
  let timer: ReturnType<typeof setTimeout> | undefined
  let hiddenAt: number | null = null
  let asleep = false
  const fallAsleep = () => {
    asleep = true
    sleep()
  }
  const visibilityChanged = () => {
    clearTimeout(timer)
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now()
      timer = setTimeout(fallAsleep, SLEEP_AFTER_MS)
      return
    }
    const away = hiddenAt === null ? 0 : Date.now() - hiddenAt
    hiddenAt = null
    // iOS freezes the app with its timers: the time away tells instead.
    if (!asleep && away >= SLEEP_AFTER_MS) fallAsleep()
    if (!asleep) return
    asleep = false
    wake()
  }
  document.addEventListener('visibilitychange', visibilityChanged)
  return () => {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', visibilityChanged)
  }
}
