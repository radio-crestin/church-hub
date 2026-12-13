import {
  type BrowserServer,
  startBrowserServer,
} from '~/features/browser-server'
import { showBootStep } from '~/features/public-app/service/showBootStep'
import { connectDemoApp } from './connectDemoApp'

/** The demo's server in this page, on a database in memory, the page's API on it. */
export async function openDemoServer(): Promise<BrowserServer> {
  const server = await startBrowserServer(
    { type: 'start', mode: 'demo' },
    showBootStep,
    () => {},
  )
  connectDemoApp(server)
  return server
}
