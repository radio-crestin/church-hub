import { untilShown } from '~/features/phone-sleep'

/**
 * Waits `ms`, or less: as soon as the device is back online or the app comes
 * back to the foreground, when a retry is most likely to work. In the
 * background it waits on until the app is shown: a phone in a pocket tries
 * nothing.
 */
export async function waitBeforeRetry(ms: number): Promise<void> {
  await new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer)
      window.removeEventListener('online', done)
      document.removeEventListener('visibilitychange', onVisible)
      resolve()
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') done()
    }
    const timer = setTimeout(done, ms)
    window.addEventListener('online', done)
    document.addEventListener('visibilitychange', onVisible)
  })
  await untilShown()
}
