import { createServer } from 'node:http'

import { forwardRequest } from './forward-request'
import { SIGNALING_RELAY_URL } from '../../playwright.config'

/**
 * Serves the test server's signaling relay address (CHURCH_HUB_SIGNALING_URL)
 * with churchhub-backend's own /signal routes: every request is passed on to
 * the running service (`serviceUrl`) as it came, CORS included. While
 * `hostGone` says so, the hosts' calls (with their host key) fail as if
 * the PC had dropped off the internet, its room left open; the listeners'
 * pass. Returns the function that stops it.
 */
export async function relayToService(
  serviceUrl: string,
  { hostGone = () => false }: { hostGone?: () => boolean } = {},
): Promise<() => void> {
  const server = createServer((req, res) => {
    if (hostGone() && req.headers.authorization) {
      res.writeHead(502).end()
      return
    }
    return forwardRequest(serviceUrl, req, res)
  })
  await new Promise<void>((resolve) =>
    server.listen(
      Number(new URL(SIGNALING_RELAY_URL).port),
      '127.0.0.1',
      resolve,
    ),
  )
  return () => {
    server.closeAllConnections()
    server.close()
  }
}
