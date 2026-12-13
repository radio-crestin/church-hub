import type { RouterHistory } from '@tanstack/react-router'

import { setAppRuntime } from '~/features/app-runtime/service/appRuntime'
import { openDemoServer } from '~/features/demo/service/openDemoServer'
import { seedDemo } from '~/features/demo/service/seedDemo'
import { readDemoOptions } from '~/features/demo/utils/readDemoOptions'
import { NetworkError } from '~/features/public-app/service/fetchFromInternet'
import { updateLoadingMessage } from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { detectSystemLanguage } from '~/service/locale'
import { captureError } from '~/utils/error-handler'
import { createLogger } from '~/utils/logger'
import { fillPhoneDemoLibrary } from './fillPhoneDemoLibrary'
import { keepDemoInPageHistory } from './keepDemoInPageHistory'
import { showPhoneDemoState } from './showPhoneDemoState'

const logger = createLogger('phone-demo')

/**
 * The demo church in the phone app: the web app's demo server in this
 * webview, Church Hub's public library and a Bible read from the internet,
 * then set up as the landing page shows it, the first song live
 * (seedDemo). True once the app may show; false: it couldn't, and the
 * loading page says why: offline, the public library empty, or a failure,
 * which is reported. `history`: its router's, kept in the page's history
 * so the phone's Back moves between its pages.
 */
export async function startPhoneDemo(history: RouterHistory): Promise<boolean> {
  updateLoadingMessage(startupText('starting'))
  const options = readDemoOptions()
  const language =
    options.language === 'system' ? detectSystemLanguage() : options.language
  try {
    await openDemoServer()
    // No church computer behind it: its pages say what needs one.
    setAppRuntime('guest')
    const songs = await fillPhoneDemoLibrary(language)
    if (!songs) {
      showPhoneDemoState('unavailable')
      return false
    }
    await seedDemo(options, songs)
    keepDemoInPageHistory(history)
    return true
  } catch (error) {
    if (error instanceof NetworkError) {
      logger.warn(`The demo needs the internet: ${error.message}`)
      showPhoneDemoState('offline')
      return false
    }
    captureError(error, { source: 'startup', component: 'phone-demo' })
    showPhoneDemoState(
      'failed',
      error instanceof Error ? error.message : undefined,
    )
    return false
  }
}
