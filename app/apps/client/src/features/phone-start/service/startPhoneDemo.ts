import { openDemoServer } from '~/features/demo/service/openDemoServer'
import { seedDemo } from '~/features/demo/service/seedDemo'
import { showDemoFailure } from '~/features/demo/service/showDemoFailure'
import { readDemoOptions } from '~/features/demo/utils/readDemoOptions'
import {
  setLoadingError,
  updateLoadingMessage,
} from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { detectSystemLanguage } from '~/service/locale'
import { createLogger } from '~/utils/logger'
import { fillPhoneDemoLibrary } from './fillPhoneDemoLibrary'

const logger = createLogger('phone-demo')

/** A fetch that never reached its server: offline (fetch rejects with a TypeError). */
const isOffline = (error: unknown) =>
  !navigator.onLine || error instanceof TypeError

/** The demo can't start without the internet: said plainly, not reported. */
function showNeedsInternet(): void {
  setLoadingError(
    startupText('demoNeedsInternet'),
    startupText('demoNeedsInternetHint'),
    { label: startupText('retry'), onClick: () => window.location.reload() },
    undefined,
    false,
  )
}

/**
 * The demo church in the phone app: the web app's demo server in this
 * webview, its songs and Bible read from the backend, then set up as the
 * landing page shows it, a song live (seedDemo). True once the app may
 * show; false: it failed, and the loading page says so.
 */
export async function startPhoneDemo(): Promise<boolean> {
  updateLoadingMessage(startupText('starting'))
  const options = readDemoOptions()
  const language =
    options.language === 'system' ? detectSystemLanguage() : options.language
  try {
    await openDemoServer()
    await fillPhoneDemoLibrary(language)
    await seedDemo(options)
    return true
  } catch (error) {
    if (!isOffline(error)) {
      showDemoFailure(error)
      return false
    }
    logger.warn(`The demo needs the internet: ${error}`)
    showNeedsInternet()
    return false
  }
}
