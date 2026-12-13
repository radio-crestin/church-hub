import { shareServer, startBrowserServer } from '~/features/browser-server'
import { showBootStep } from '~/features/public-app/service/showBootStep'
import {
  setLoadingError,
  updateLoadingMessage,
} from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { captureError } from '~/utils/error-handler'
import { connectDemoApp } from './connectDemoApp'
import { announceDemoReady, announceDemoStarted } from './demoMessages'
import { openDemoAt } from './demoRoute'
import { seedDemo } from './seedDemo'
import { readDemoOptions } from '../utils/readDemoOptions'

/**
 * `/demo`: the whole app as a guest on the Church Hub library, for the
 * landing page to embed (docs/landing-demo.md). Its server runs in this
 * page on a database in memory, fresh on every load; no church, no sign-in,
 * no sync, no analytics, and none of the web app's storage
 * (isolateDemoStorage). It opens on the song the landing page shows, live,
 * and lets the screen frame beside it (`/demo/screen`) show what it projects.
 * The phone app runs it too (features/phone-start). False: it failed, and
 * says so on the loading page.
 */
export async function startDemo(): Promise<boolean> {
  updateLoadingMessage(startupText('starting'))
  try {
    const server = await startBrowserServer(
      { type: 'start', mode: 'demo' },
      showBootStep,
      () => {},
    )
    connectDemoApp(server)
    openDemoAt(`/songs/${await seedDemo(readDemoOptions())}`)
    announceDemoStarted()
    shareServer(server)
    await import('~/router')
    announceDemoReady()
    return true
  } catch (error) {
    captureError(error, { source: 'startup', component: 'demo' })
    setLoadingError(
      startupText('errorWebStart'),
      startupText('retryHint'),
      { label: startupText('retry'), onClick: () => window.location.reload() },
      error instanceof Error ? error.message : undefined,
    )
    return false
  }
}
