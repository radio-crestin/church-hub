import { afterEach, beforeEach, expect, test } from 'bun:test'
import adminApp from '../src/admin/adminApp'
import app from '../src/index'
import { createHubFetch } from '../src/node/createHubFetch'
import cdn from '../src/routes/cdn'
import type { Bindings } from '../src/types'
import { BackupHarness, backupEnv } from './support/backupHarness'

/**
 * The admin panel on the public bases (createHubFetch): at <base>/admin on
 * the hub (`/api` prefix) and on the older host, signed in with Google
 * through a callback on the base the sign-in started on, the allowlist
 * checked on every call, its cookies Secure, HttpOnly and SameSite, every
 * request rate limited per IP; /metrics stays on the internal listener.
 * Run with `bun test` from churchhub-backend/.
 */
const HUB = 'https://hub.test/api'
const OLD = 'https://old-api.test'
const ADMIN = { sub: 'google-sub-admin', email: 'admin@example.com' }
const USER = { sub: 'google-sub-user', email: 'user@example.com' }

const hubFetch = createHubFetch({ api: app, cdn, admin: adminApp })
let harness: BackupHarness

function onBase(base: string, env: Bindings = harness.env) {
  harness.panel = { base, serve: (request) => hubFetch(request, env) }
}

beforeEach(() => {
  harness = new BackupHarness(
    backupEnv({
      ADMIN_EMAILS: ADMIN.email,
      PUBLIC_BASE_URL: HUB,
      PUBLIC_BASE_URL_ALIASES: OLD,
      // The local listener's callback, as a deployment keeps it configured.
      ADMIN_REDIRECT_URI: 'http://localhost:8788/admin/callback',
    })
  )
  harness.install()
  onBase(HUB)
})
afterEach(() => harness.restore())

test('the panel opens on every public base, its links relative to it', async () => {
  for (const base of [HUB, OLD]) {
    const page = await hubFetch(new Request(`${base}/admin`), harness.env)
    expect(page.status).toBe(200)
    expect(page.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'")
    const html = await page.text()
    expect(html).toContain('href="admin/sign-in"')
    expect(html).toContain("fetch('admin/api' + path")
  }
})

test("the sign-in's Google callback is on the base it started on", async () => {
  for (const base of [HUB, OLD]) {
    onBase(base)
    const signedIn = await harness.adminSignIn(ADMIN)
    expect(signedIn.redirectUri).toBe(`${base}/admin/callback`)
    expect(signedIn.status).toBe(200)
    // Back to the panel under the same prefix.
    expect(signedIn.page).toContain('url=../admin')
  }
})

test('every API call needs a signed-in admin of the allowlist', async () => {
  for (const cookie of [null, '__Host-chadmin=forged']) {
    expect((await harness.adminApi('/session', { cookie })).status).toBe(403)
  }
  const refused = await harness.adminSignIn(USER)
  expect(refused.status).toBe(403)
  expect(refused.cookie).toBeNull()

  const { cookie } = await harness.adminSignIn(ADMIN)
  expect((await harness.adminApi('/session', { cookie })).status).toBe(200)
  // Taken off the allowlist, the same session is refused at once.
  onBase(HUB, { ...harness.env, ADMIN_EMAILS: 'someone.else@example.com' })
  expect((await harness.adminApi('/session', { cookie })).status).toBe(403)
})

test('its cookies are Secure, HttpOnly and SameSite; changes need the CSRF token', async () => {
  const { setCookie, cookie } = await harness.adminSignIn(ADMIN)
  expect(setCookie).toMatch(/__Host-chadmin=.*Path=\/.*HttpOnly.*Secure.*SameSite=Strict/)
  const { csrfToken } = (await (await harness.adminApi('/session', { cookie })).json()) as {
    csrfToken: string
  }
  const signOut = (csrf?: string) =>
    harness.adminApi('/sign-out', { method: 'POST', body: {}, cookie, csrf })
  expect((await signOut()).status).toBe(403)
  expect((await signOut(csrfToken)).status).toBe(200)
})

test('every request counts against the per-IP rate limit', async () => {
  let calls = 0
  const limited = {
    ...harness.env,
    PUBLIC_RATE_LIMITER: { limit: async () => ({ success: ++calls <= 2 }) },
  } as unknown as Bindings
  const visit = () => hubFetch(new Request(`${HUB}/admin`), limited)
  expect((await visit()).status).toBe(200)
  expect((await visit()).status).toBe(200)
  expect((await visit()).status).toBe(429)
})

test('/metrics stays internal; the panel answers on the public bases only', async () => {
  expect((await hubFetch(new Request(`${HUB}/metrics`), harness.env)).status).toBe(404)
  expect((await hubFetch(new Request(`${HUB}/adminx`), harness.env)).status).toBe(404)
  // Outside the hub's prefix, or on an address that is no public base.
  for (const url of ['https://hub.test/admin', 'http://10.0.0.5:8787/admin']) {
    expect((await hubFetch(new Request(url), harness.env)).status).toBe(404)
  }
})
