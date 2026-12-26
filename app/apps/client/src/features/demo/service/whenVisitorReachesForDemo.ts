import { whenLoadingScreenGone } from '~/features/startup/whenLoadingScreenGone'
import { isFramedDemo } from './demoMessages'

/** What tells the visitor reached for the app: a pointer over it, a touch, a key. */
const REACHES = ['pointerover', 'pointerdown', 'wheel', 'keydown', 'focusin']

/**
 * When the demo loads what its first page doesn't need: the rest of its
 * library (about 11 MB of songs and Bibles, and a minute of a core to seed
 * them) and its other pages. Opened on its own, once its loading page is
 * gone; in the landing page's frame, once the visitor also reaches for it,
 * so a visitor who only reads the page never pays for it.
 */
export async function whenVisitorReachesForDemo(): Promise<void> {
  await whenLoadingScreenGone()
  if (!isFramedDemo()) return
  await new Promise<void>((resolve) => {
    const reached = () => {
      for (const type of REACHES) {
        document.removeEventListener(type, reached, true)
      }
      resolve()
    }
    for (const type of REACHES) {
      document.addEventListener(type, reached, { capture: true, passive: true })
    }
  })
}
