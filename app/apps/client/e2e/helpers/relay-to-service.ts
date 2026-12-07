import { createServer } from 'node:http'

import { forwardRequest } from './forward-request'
import { SIGNALING_RELAY_URL } from '../../playwright.config'

/**
 * Serves the test server's signaling relay address (CHURCH_HUB_SIGNALING_URL)
 * with churchhub-backend's own /signal routes: every request is passed on to
 * the running service (`serviceUrl`) as it came, CORS included. Returns the
 * function that stops it.
 */
export async function relayToService(serviceUrl: string): Promise<() => void> {
  const server = createServer((req, res) =>
    forwardRequest(serviceUrl, req, res),
  )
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
