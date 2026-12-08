import { yieldToIdle } from '~/utils/async-utils'
import { createLogger } from '~/utils/logger'
import { keepLoadedAppFiles } from './keepLoadedAppFiles'
import { registerSW } from 'virtual:pwa-register'
import { markStep } from '../utils/markStep'
import { whenContentShown } from '../utils/whenContentShown'

const logger = createLogger('public-app')

/** A page that never marks its content registers after this. */
const CONTENT_MAX_WAIT_MS = 30_000
const IDLE_MAX_WAIT_MS = 5_000

/**
 * Installs the web app's service worker once the page shows its content
 * and the browser is idle, after `load` (registerSW waits for it), so it
 * never competes with a first visit's downloads. On a page it did not
 * control yet, it then keeps what the page loaded (keepLoadedAppFiles). A
 * new version installs in the background and reloads the page
 * (registerType `autoUpdate`, publicAppBuild.ts).
 */
export async function registerServiceWorkerWhenIdle(): Promise<void> {
  if (!('serviceWorker' in navigator)) return
  const controlled = Boolean(navigator.serviceWorker.controller)
  await whenContentShown(CONTENT_MAX_WAIT_MS)
  await yieldToIdle(IDLE_MAX_WAIT_MS)
  registerSW({
    onRegisteredSW: () => {
      markStep('sw-registered')
      if (!controlled) void keepLoadedAppFiles()
    },
    onRegisterError: (error) =>
      logger.warn('Could not install the service worker', error),
  })
}
