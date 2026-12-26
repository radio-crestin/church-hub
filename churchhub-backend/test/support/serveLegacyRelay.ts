/**
 * The legacy host's forwarder (src/legacy-relay/worker.ts) on Bun, for the
 * desktop app's e2e suite, in front of the backend at BACKEND_URL. Prints a
 * line per call it passes on:
 *
 *   PORT=8789 BACKEND_URL=http://127.0.0.1:8788 bun test/support/serveLegacyRelay.ts
 */
import worker from '../../src/legacy-relay/worker'

const port = Number(process.env.PORT ?? 8789)
const hostname = '127.0.0.1'
const env = { BACKEND_URL: process.env.BACKEND_URL ?? '' }

Bun.serve({
  port,
  hostname,
  idleTimeout: 60,
  fetch: (request) => {
    console.log(`${request.method} ${new URL(request.url).pathname}`)
    // Bun unpacks a compressed answer but keeps its header; Workers pass it on.
    request.headers.set('accept-encoding', 'identity')
    return worker.fetch(request, env)
  },
})
console.log(`[legacy-relay] listening on http://${hostname}:${port}`)
