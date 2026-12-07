import { expect, test } from 'bun:test'
import adminApp from '../src/admin/adminApp'
import app from '../src/index'
import { createMemoryKv } from '../src/node/createMemoryKv'
import { createHubFetch } from '../src/node/createHubFetch'
import cdn from '../src/routes/cdn'
import type { Bindings } from '../src/types'

/**
 * Nothing the backend answers on the hub is a page to show inside another:
 * every answer (JSON, errors, its own pages, the admin panel's) sends CSP
 * `frame-ancestors 'none'`, so a custom page's frame that is redirected to
 * the hub shows nothing. A page with its own policy keeps it. Run with
 * `bun test` from churchhub-backend/.
 */
const HUB = 'https://hub.test/api'
const ROOM = 'r'.repeat(24)
const env = {
  ALLOWED_ORIGINS: 'https://hub.test',
  PUBLIC_BASE_URL: HUB,
  ADMIN_PUBLIC_BASE: HUB,
  SIGNALING_KV: createMemoryKv(),
} as unknown as Bindings

const hubFetch = createHubFetch({ api: app, cdn, admin: adminApp })
const policyOf = async (path: string) =>
  (await hubFetch(new Request(`https://hub.test${path}`), env)).headers.get('Content-Security-Policy')

test.each([
  ['/api/health', 'JSON'],
  ['/api/sync/member/churches', 'an error (503: not configured)'],
  ['/api/no-such-route', 'not found'],
  ['/api/sync/docs', 'a page'],
  ['/api/admin', 'the admin panel'],
  ['/api/admin/api/session', 'the admin panel’s API'],
  ['/cdn/churches/x/page.html', 'a bucket object'],
])('%s (%s) refuses every frame', async (path) => {
  expect(await policyOf(path)).toContain("frame-ancestors 'none'")
})

test('a page with its own policy keeps it, framed by nobody', async () => {
  const policy = await policyOf(`/api/listen/${ROOM}`)
  expect(policy).toContain("script-src 'nonce-")
  expect(policy?.match(/frame-ancestors/g)).toHaveLength(1)
  expect(policy).toContain("frame-ancestors 'none'")
})
