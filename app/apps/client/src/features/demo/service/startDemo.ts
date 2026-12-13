import { shareServer } from '~/features/browser-server'
import {
  setLoadingError,
  updateLoadingMessage,
} from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { captureError } from '~/utils/error-handler'
import { announceDemoReady, announceDemoStarted } from './demoMessages'
import { openDemoAt } from './demoRoute'
import { openDemoServer } from './openDemoServer'
import { seedDemo } from './seedDemo'
import { readDemoOptions } from '../utils/readDemoOptions'

/**
 * `/demo`: the whole app as a guest on the Church Hub library, for the
 * landing page to embed (docs/landing-demo.md). Its server runs in this
 * page on a database in memory, fresh on every load; no church, no sign-in,
 * no sync, no analytics, and none of the web app's storage
 * (isolateDemoStorage). It opens on the song the landing page shows, live,
 * and lets the screen frame beside it (`/demo/screen`) show what it projects.
 */
export async function startDemo(): Promise<void> {
  updateLoadingMessage(startupText('starting'))
  try {
    const server = await openDemoServer()
    openDemoAt(`/songs/${await seedDemo(readDemoOptions())}`)
    announceDemoStarted()
    shareServer(server)
    await import('~/router')
    announceDemoReady()
  } catch (error) {
    captureError(error, { source: 'startup', component: 'demo' })
    setLoadingError(
      startupText('errorWebStart'),
      startupText('retryHint'),
      { label: startupText('retry'), onClick: () => window.location.reload() },
      error instanceof Error ? error.message : undefined,
    )
  }
}
