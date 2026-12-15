import type { RouterHistory } from '@tanstack/react-router'

import { setAppRuntime } from '~/features/app-runtime/service/appRuntime'
import { openDemoStartPage } from '~/features/demo/service/demoRoute'
import { openDemoServer } from '~/features/demo/service/openDemoServer'
import { seedDemo } from '~/features/demo/service/seedDemo'
import { readDemoOptions } from '~/features/demo/utils/readDemoOptions'
import { updateLoadingMessage } from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { detectSystemLanguage } from '~/service/locale'
import { captureError } from '~/utils/error-handler'
import { createLogger } from '~/utils/logger'
import { addDemoBible } from './addDemoBible'
import { keepDemoInPageHistory } from './keepDemoInPageHistory'
import { showPhoneDemoState } from './showPhoneDemoState'

const logger = createLogger('phone-demo')

/**
 * The demo church in the phone app: the web app's demo server in this
 * webview, on the landing page's songs (read from the public web app on
 * the hub: the phone app ships no lyrics) and a Bible read from the
 * internet, then set up as the landing page shows it, the first song live
 * (seedDemo), and opened on Songs, as every demo is. True once the app
 * may show; false: it couldn't, and the loading page says why: offline,
 * or a failure, which is reported.
 * `history`: its router's, kept in the page's history so the phone's Back
 * moves between its pages.
 */
export async function startPhoneDemo(history: RouterHistory): Promise<boolean> {
  updateLoadingMessage(startupText('starting'))
  const options = readDemoOptions()
  const language =
    options.language === 'system' ? detectSystemLanguage() : options.language
  try {
    await openDemoServer()
    // No church computer behind it: its pages say what needs one, but
    // music and the live stream, which it plays on stand-ins.
    setAppRuntime('demo')
    const [, songId] = await Promise.all([
      addDemoBible(language),
      seedDemo(options),
    ])
    openDemoStartPage(songId)
    keepDemoInPageHistory(history)
    return true
  } catch (error) {
    if (!navigator.onLine) {
      logger.warn(`The demo needs the internet: ${error}`)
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
