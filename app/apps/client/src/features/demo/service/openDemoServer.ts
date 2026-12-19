import {
  type BrowserServer,
  startBrowserServer,
  type TabSharing,
} from '~/features/browser-server'
import { showBootStep } from '~/features/public-app/service/showBootStep'
import { connectDemoApp } from './connectDemoApp'
import { whenVisitorReachesForDemo } from './whenVisitorReachesForDemo'

/**
 * The demo's server in this page, on a database in memory, the page's API
 * on it; the rest of its library fills in once the visitor reaches for it
 * (whenVisitorReachesForDemo). `tabs`: the other tabs it serves
 * (demoTabSharing).
 */
export async function openDemoServer(
  tabs?: TabSharing,
): Promise<BrowserServer> {
  const server = await startBrowserServer(
    { type: 'start', mode: 'demo', tabs },
    showBootStep,
    () => {},
    () => {},
    whenVisitorReachesForDemo,
  )
  connectDemoApp(server)
  return server
}
