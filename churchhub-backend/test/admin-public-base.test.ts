import { afterEach, beforeEach, expect, test } from 'bun:test'
import adminApp from '../src/admin/adminApp'
import app from '../src/index'
import { createHubFetch } from '../src/node/createHubFetch'
import cdn from '../src/routes/cdn'
import type { Bindings } from '../src/types'
import { BackupHarness, backupEnv } from './support/backupHarness'

/**
 * The admin panel on a public base (createHubFetch): only on the one base
 * ADMIN_PUBLIC_BASE names, at <base>/admin, signed in with Google through a
 * callback on that base; its cookies scoped to the panel's path; changes
 * only from the panel's own pages; the allowlist checked on every call;
 * nothing written to the audit log for anyone not signed in; every request
 * rate limited per IP, and no panel at all without a limiter; /metrics
 * stays on the internal listener. Run with `bun test` from churchhub-backend/.
 */
const HUB = 'https://hub.test/api'
const OLD = 'https://old-api.test'
const ADMIN = { sub: 'google-sub-admin', email: 'admin@example.com' }
const USER = { sub: 'google-sub-user', email: 'user@example.com' }
const allow = { limit: async () => ({ success: true }) }

const hubFetch = createHubFetch({ api: app, cdn, admin: adminApp })
let harness: BackupHarness

function onBase(base: string, env: Bindings = harness.env) {
  harness.panel = { base, serve: (request) => hubFetch(request, env) }
}
const visit = (url: string, env: Bindings = harness.env) => hubFetch(new Request(url), env)
const auditKeys = () => harness.s3.keys().filter((key) => key.startsWith('admin/audit/'))

beforeEach(() => {
  harness = new BackupHarness(
    backupEnv({
      ADMIN_EMAILS: ADMIN.email,
      PUBLIC_BASE_URL: HUB,
      PUBLIC_BASE_URL_ALIASES: OLD,
      ADMIN_PUBLIC_BASE: `${HUB}/`,
      // The local listener's callback, as a deployment keeps it configured.
      ADMIN_REDIRECT_URI: 'http://localhost:8788/admin/callback',
      PUBLIC_RATE_LIMITER: allow,
    } as unknown as Partial<Bindings>)
  )
  harness.install()
  onBase(HUB)
})
afterEach(() => harness.restore())

test('the panel opens on the one base it is configured on, nowhere else', async () => {
  const page = await visit(`${HUB}/admin`)
  expect(page.status).toBe(200)
  expect(page.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'")
  expect(page.headers.get('Referrer-Policy')).toBe('same-origin')
  const html = await page.text()
  expect(html).toContain('href="admin/sign-in"')
  expect(html).toContain("fetch('admin/api' + path")

  // Another alias, outside the prefix, an address that is no base: no panel.
  for (const url of [`${OLD}/admin`, 'https://hub.test/admin', 'http://10.0.0.5:8787/admin']) {
    expect((await visit(url)).status).toBe(404)
  }
  // Not configured: on the admin listener only.
  const { ADMIN_PUBLIC_BASE: _, ...listenerOnly } = harness.env
  expect((await visit(`${HUB}/admin`, listenerOnly as Bindings)).status).toBe(404)
})

test('its sign-in comes back to its base; its cookies are for the panel’s path only', async () => {
  const signedIn = await harness.adminSignIn(ADMIN)
  expect(signedIn.redirectUri).toBe(`${HUB}/admin/callback`)
  expect(signedIn.status).toBe(200)
  expect(signedIn.page).toContain('url=../admin')
  const session = signedIn.setCookie.split('\n').find((line) => line.startsWith('__Secure-chadmin='))
  expect(session).toMatch(/Path=\/api\/admin(;|$)/)
  expect(session).toMatch(/HttpOnly/)
  expect(session).toMatch(/Secure/)
  expect(session).toMatch(/SameSite=Strict/)
})

test('every API call needs a signed-in admin of the allowlist', async () => {
  for (const cookie of [null, '__Secure-chadmin=forged']) {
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

test('nobody signed out writes to the audit log', async () => {
  await harness.adminSignIn(USER)
  for (let n = 0; n < 5; n++) {
    await harness.adminApi('/accounts', { cookie: null })
    await harness.adminApi('/sign-out', { method: 'POST', body: {}, cookie: '__Secure-chadmin=forged' })
  }
  expect(auditKeys()).toEqual([])
  await harness.adminSignIn(ADMIN)
  expect(auditKeys()).toHaveLength(1)
})

test('changes come only from the panel’s own pages, with the CSRF token', async () => {
  const { cookie } = await harness.adminSignIn(ADMIN)
  const { csrfToken } = (await (await harness.adminApi('/session', { cookie })).json()) as {
    csrfToken: string
  }
  const signOut = (csrf?: string, headers?: Record<string, string>) =>
    harness.adminApi('/sign-out', { method: 'POST', body: {}, cookie, csrf, headers })
  expect((await signOut()).status).toBe(403)
  // The web app's pages share the host: they are not the panel.
  expect((await signOut(csrfToken, { Referer: 'https://hub.test/some-church' })).status).toBe(403)
  expect((await signOut(csrfToken, { Referer: 'https://hub.test/api/sync/docs' })).status).toBe(403)
  expect((await signOut(csrfToken, { 'Sec-Fetch-Site': 'same-site' })).status).toBe(403)
  expect((await signOut(csrfToken)).status).toBe(200)
})

test('every request counts against the per-IP rate limit; none configured, no panel', async () => {
  let calls = 0
  const limited = {
    ...harness.env,
    PUBLIC_RATE_LIMITER: { limit: async () => ({ success: ++calls <= 2 }) },
  } as unknown as Bindings
  expect((await visit(`${HUB}/admin`, limited)).status).toBe(200)
  expect((await visit(`${HUB}/admin`, limited)).status).toBe(200)
  expect((await visit(`${HUB}/admin`, limited)).status).toBe(429)

  const { PUBLIC_RATE_LIMITER: _, ...unlimited } = harness.env
  expect((await visit(`${HUB}/admin`, unlimited as Bindings)).status).toBe(503)
})

test('/metrics is never public', async () => {
  expect((await visit(`${HUB}/metrics`)).status).toBe(404)
  expect((await visit(`${HUB}/admin/metrics`)).status).toBe(404)
})

test('on a base under a prefix of a host that also serves the web app, the panel stays its own', async () => {
  // The hub: the web app at https://hub.test/, the API and the panel under /api.
  const signedIn = await harness.adminSignIn(ADMIN)
  const cookies = signedIn.setCookie.split('\n').filter((line) => line.startsWith('__Secure-chadmin'))
  // Neither the session nor the sign-in's flow cookie reaches the web app's pages or the API.
  for (const cookie of cookies) expect(cookie).toMatch(/Path=\/api\/admin(;|$)/)

  const { csrfToken } = (await (await harness.adminApi('/session', { cookie: signedIn.cookie })).json()) as {
    csrfToken: string
  }
  const signOut = (headers: Record<string, string>) =>
    harness.adminApi('/sign-out', { method: 'POST', body: {}, cookie: signedIn.cookie, csrf: csrfToken, headers })
  // Same origin, but not the panel: the web app's pages, the API, a look-alike path.
  for (const referer of [
    'https://hub.test/login',
    'https://hub.test/biserica-harul-cluj',
    'https://hub.test/api',
    'https://hub.test/api/sync/docs',
    'https://hub.test/api/adminx',
    'https://hub.test/admin',
  ]) {
    const refused = await signOut({ Origin: 'https://hub.test', Referer: referer })
    expect(`${referer} ${refused.status}`).toBe(`${referer} 403`)
  }
  expect((await signOut({ Origin: 'https://hub.test', Referer: 'https://hub.test/api/admin' })).status).toBe(200)
})
