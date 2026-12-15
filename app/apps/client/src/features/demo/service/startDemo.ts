import { setAppRuntime } from '~/features/app-runtime/service/appRuntime'
import { shareServer } from '~/features/browser-server'
import {
  setLoadingError,
  skipLoadingScreenFade,
  updateLoadingMessage,
} from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { whenLoadingScreenGone } from '~/features/startup/whenLoadingScreenGone'
import { captureError } from '~/utils/error-handler'
import {
  announceDemoReady,
  announceDemoStarted,
  isFramedDemo,
} from './demoMessages'
import { openDemoStartPage } from './demoRoute'
import { demoTabSharing } from './demoTabSharing'
import { openDemoServer } from './openDemoServer'
import { seedDemo } from './seedDemo'
import { readDemoOptions } from '../utils/readDemoOptions'

/**
 * `/demo`: the whole app as a guest on the Church Hub library, for the
 * landing page to embed (docs/landing-demo.md). Its server runs in this
 * page on a database in memory, fresh on every load; no church, no sign-in,
 * no sync, no analytics, and none of the web app's storage
 * (isolateDemoStorage). It opens on the song the landing page shows, live,
 * and lets its screen (`/demo/screen`) show what it projects: the frame
 * beside it, or a tab of its own (demoTabSharing).
 * It says it is ready once that song is on screen, the loading page gone.
 */
export async function startDemo(): Promise<void> {
  if (isFramedDemo()) skipLoadingScreenFade()
  updateLoadingMessage(startupText('starting'))
  try {
    const server = await openDemoServer(demoTabSharing())
    // No church computer behind it: its pages say what needs one, but
    // music and the live stream, which it plays on stand-ins.
    setAppRuntime('demo')
    openDemoStartPage(await seedDemo(readDemoOptions()))
    announceDemoStarted()
    shareServer(server)
    await import('~/router')
    await whenLoadingScreenGone()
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
