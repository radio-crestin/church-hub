import { setAppRuntime } from '~/features/app-runtime/service/appRuntime'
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

/** A demo that can't start yet (offline, the public library empty): said plainly, not reported. */
function showDemoNotice(offline: boolean): void {
  setLoadingError(
    startupText(offline ? 'demoNeedsInternet' : 'demoUnavailable'),
    startupText(offline ? 'demoNeedsInternetHint' : 'demoUnavailableHint'),
    { label: startupText('retry'), onClick: () => window.location.reload() },
    undefined,
    false,
  )
}

/**
 * The demo church in the phone app: the web app's demo server in this
 * webview, Church Hub's public library and a Bible read from the internet,
 * then set up as the landing page shows it, the first song live
 * (seedDemo). True once the app may show; false: it couldn't, and the
 * loading page says so.
 */
export async function startPhoneDemo(): Promise<boolean> {
  updateLoadingMessage(startupText('starting'))
  const options = readDemoOptions()
  const language =
    options.language === 'system' ? detectSystemLanguage() : options.language
  try {
    await openDemoServer()
    // No church computer behind it: its pages say what needs one.
    setAppRuntime('guest')
    const titles = await fillPhoneDemoLibrary(language)
    if (!titles) {
      showDemoNotice(false)
      return false
    }
    await seedDemo(
      options,
      titles.map((title) => ({ title })),
    )
    return true
  } catch (error) {
    if (!isOffline(error)) {
      showDemoFailure(error)
      return false
    }
    logger.warn(`The demo needs the internet: ${error}`)
    showDemoNotice(true)
    return false
  }
}
