import { afterEach, beforeEach, expect, setSystemTime, test } from 'bun:test'
import adminApp from '../src/admin/adminApp'
import { readAudit } from '../src/admin/auditLog'
import { readBackupSettings } from '../src/backup/backupSettings'
import { createBackupBucket } from '../src/backup/storage/createBackupBucket'
import app from '../src/index'
import { createHubFetch } from '../src/node/createHubFetch'
import cdn from '../src/routes/cdn'
import { createTicket, type TicketKind, verifyTicket } from '../src/sync/owner/ownerTicket'
import type { Bindings } from '../src/types'
import { BackupHarness, backupEnv } from './support/backupHarness'

/**
 * The web app's sign-in, kept (routes/memberSession.ts): after Google, the
 * web app trades its ticket for an HttpOnly cookie scoped to the member
 * routes, and later visits trade the cookie for a fresh hour-long ticket,
 * an admin's only while the account is on the allowlist and for 12 hours,
 * a member's for 30 days; signing out ends it. On the hub the admin panel
 * shares the sign-in both ways: the panel's page gets its session from the
 * web app's, and the panel's own Google sign-in signs the web app in.
 * Run with `bun test` from churchhub-backend/.
 */
const HUB = 'https://hub.test/api'
const WEB = 'https://hub.test'
const SYNC_SECRET = 'test-sync-secret'
const ADMIN = { googleSub: 'sub-admin', email: 'admin@example.com' }
const MEMBER = { googleSub: 'sub-member', email: 'singer@example.com' }
const allow = { limit: async () => ({ success: true }) }
const HOUR = 60 * 60 * 1000

const hubFetch = createHubFetch({ api: app, cdn, admin: adminApp })
let harness: BackupHarness

beforeEach(() => {
  harness = new BackupHarness(
    backupEnv({
      SYNC_SECRET,
      S3_ENDPOINT: 'https://s3.test',
      S3_BUCKET: 'sync',
      S3_STATE_BUCKET: 'sync-states',
      S3_ACCESS_KEY_ID: 'test-access-key',
      S3_SECRET_ACCESS_KEY: 'test-secret-key',
      S3_PUBLIC_URL: 'https://bucket.test/sync',
      ALLOWED_ORIGINS: 'https://web.test',
      ADMIN_EMAILS: ADMIN.email,
      PUBLIC_BASE_URL: HUB,
      ADMIN_PUBLIC_BASE: HUB,
      PUBLIC_RATE_LIMITER: allow,
    } as unknown as Partial<Bindings>)
  )
  harness.install()
  harness.panel = { base: HUB, serve: (request) => hubFetch(request, harness.env) }
})
afterEach(() => {
  setSystemTime()
  harness.restore()
})

interface Renewed {
  email: string
  superAdmin: boolean
  ticket: string
  expiresAt: number
  sessionExpiresAt: number
}

const request = (path: string, init: RequestInit = {}, env: Bindings = harness.env) =>
  hubFetch(new Request(`${HUB}${path}`, init), env)

const cookieLine = (response: Response, name: string) =>
  response.headers.getSetCookie().find((line) => line.startsWith(`${name}=`)) ?? null
const cookieOf = (response: Response, name: string) => {
  const value = cookieLine(response, name)?.split(';')[0].slice(name.length + 1)
  return value ? `${name}=${value}` : null
}

/** The web app after Google: its ticket traded for the session cookie. */
async function signIn(account: typeof ADMIN, kind: TicketKind) {
  const { ticket } = await createTicket(kind, account, SYNC_SECRET)
  const response = await request('/sync/member/session', {
    method: 'POST',
    headers: { Authorization: `Bearer ${ticket}`, Origin: WEB },
  })
  return { response, cookie: cookieOf(response, '__Secure-chweb') }
}

/** A later visit of the web app (or the panel's page, with its headers). */
const refresh = (cookie: string | null, headers: Record<string, string> = { Origin: WEB }, env?: Bindings) =>
  request(
    '/sync/member/session/refresh',
    { method: 'POST', headers: { ...headers, ...(cookie && { Cookie: cookie }) } },
    env
  )

const asPanel = { Host: 'hub.test', Origin: WEB, Referer: `${HUB}/admin`, 'Sec-Fetch-Site': 'same-origin' }

test('a member signs in once: the session cookie is HttpOnly, Strict and only for the member routes', async () => {
  const { response, cookie } = await signIn(MEMBER, 'owner')
  expect(response.status).toBe(201)
  const line = cookieLine(response, '__Secure-chweb') ?? ''
  expect(line).toMatch(/Path=\/api\/sync\/member(;|$)/)
  expect(line).toMatch(/HttpOnly/)
  expect(line).toMatch(/Secure/)
  expect(line).toMatch(/SameSite=Strict/)
  expect(line).toMatch(/Max-Age=2592000/)
  const first = (await response.json()) as Renewed
  expect(first).toMatchObject({ email: MEMBER.email, superAdmin: false })
  expect(first.ticket.startsWith('cho_')).toBe(true)

  // A later visit: a fresh member ticket, no Google.
  const later = await refresh(cookie)
  expect(later.status).toBe(200)
  const renewed = (await later.json()) as Renewed
  expect(renewed.superAdmin).toBe(false)
  expect(await verifyTicket('owner', renewed.ticket, SYNC_SECRET)).toEqual(MEMBER)
  // The cookie is no credential on the member routes themselves.
  const listed = await request('/sync/member/churches', { headers: { Cookie: cookie ?? '' } })
  expect(listed.status).toBe(401)
})

test('only the web app and the service’s own pages may use the cookie', async () => {
  const { cookie } = await signIn(MEMBER, 'owner')
  expect((await refresh(cookie, {})).status).toBe(403)
  expect((await refresh(cookie, { Origin: 'https://evil.test' })).status).toBe(403)
  expect((await refresh(cookie, { Origin: 'https://other.hub.test' })).status).toBe(403)
  expect((await refresh(cookie, { Origin: 'https://web.test' })).status).toBe(200)
  expect((await refresh(cookie, { Origin: WEB })).status).toBe(200)
})

test('no session, a forged one or an expired one: sign in with Google again', async () => {
  expect((await refresh(null)).status).toBe(401)
  expect((await refresh('__Secure-chweb=chws_forged.00')).status).toBe(401)

  const { cookie } = await signIn(MEMBER, 'owner')
  setSystemTime(new Date(Date.now() + 29 * 24 * HOUR))
  expect((await refresh(cookie)).status).toBe(200)
  setSystemTime(new Date(Date.now() + 2 * 24 * HOUR))
  const expired = await refresh(cookie)
  expect(expired.status).toBe(401)
  expect(((await expired.json()) as { code: string }).code).toBe('no_session')
  expect(cookieLine(expired, '__Secure-chweb')).toMatch(/Max-Age=0/)
})

test('signing out ends it, here and in the panel on the same host', async () => {
  const { cookie } = await signIn(MEMBER, 'owner')
  const out = await request('/sync/member/session', { method: 'DELETE', headers: { Origin: WEB, Cookie: cookie ?? '' } })
  expect(out.status).toBe(200)
  expect(cookieLine(out, '__Secure-chweb')).toMatch(/Max-Age=0.*Path=\/api\/sync\/member|Path=\/api\/sync\/member.*Max-Age=0/)
  expect(cookieLine(out, '__Secure-chadmin')).toMatch(/Path=\/api\/admin/)
  // From another site, refused.
  expect((await request('/sync/member/session', { method: 'DELETE', headers: { Origin: 'https://evil.test' } })).status).toBe(403)
})

test('an admin session: admin tickets renewed hourly while on the allowlist, for 12 hours', async () => {
  // A member's ticket from an allowlisted account makes only a member's session.
  const asOwner = (await (await signIn(ADMIN, 'owner')).response.json()) as Renewed
  expect(asOwner.superAdmin).toBe(false)

  const { response, cookie } = await signIn(ADMIN, 'admin')
  expect(cookieLine(response, '__Secure-chweb')).toMatch(/Max-Age=43200/)
  expect(((await response.json()) as Renewed).ticket.startsWith('cha_')).toBe(true)

  // Two hours on, the first ticket expired: a new admin ticket, silently.
  setSystemTime(new Date(Date.now() + 2 * HOUR))
  const renewed = (await (await refresh(cookie)).json()) as Renewed
  expect(renewed.superAdmin).toBe(true)
  expect(await verifyTicket('admin', renewed.ticket, SYNC_SECRET)).toEqual(ADMIN)

  // Off the allowlist: the same session gives a member's ticket only.
  const offList = { ...harness.env, ADMIN_EMAILS: 'someone.else@example.com' }
  const demoted = (await (await refresh(cookie, { Origin: WEB }, offList)).json()) as Renewed
  expect(demoted.superAdmin).toBe(false)
  expect(demoted.ticket.startsWith('cho_')).toBe(true)

  // After 12 hours: Google again.
  setSystemTime(new Date(Date.now() + 11 * HOUR))
  expect((await refresh(cookie)).status).toBe(401)
})

test('single sign-on: the panel’s page gets its session from the web app’s, audited', async () => {
  const { cookie } = await signIn(ADMIN, 'admin')
  // The web app's own refreshes never touch the panel.
  expect(cookieLine(await refresh(cookie), '__Secure-chadmin')).toBeNull()

  const fromPanel = await refresh(cookie, asPanel)
  expect(fromPanel.status).toBe(200)
  const line = cookieLine(fromPanel, '__Secure-chadmin') ?? ''
  expect(line).toMatch(/Path=\/api\/admin(;|$)/)
  expect(line).toMatch(/HttpOnly/)
  expect(line).toMatch(/SameSite=Strict/)
  const panel = cookieOf(fromPanel, '__Secure-chadmin')
  const session = await harness.adminApi('/session', { cookie: panel })
  expect(session.status).toBe(200)
  expect(await session.json()).toMatchObject({ email: ADMIN.email, webAppUrl: `${WEB}/login` })

  const bucket = createBackupBucket(readBackupSettings(harness.env).bucket)
  const signIns = (await readAudit(bucket, 10)).filter((entry) => entry.action === 'sign_in')
  expect(signIns).toEqual([expect.objectContaining({ admin: ADMIN.email, after: { via: 'web_session' } })])

  // Not for a member, nor for an admin taken off the allowlist.
  const member = await signIn(MEMBER, 'owner')
  expect(cookieLine(await refresh(member.cookie, asPanel), '__Secure-chadmin')).toBeNull()
  const offList = { ...harness.env, ADMIN_EMAILS: 'someone.else@example.com' }
  expect(cookieLine(await refresh(cookie, asPanel, offList), '__Secure-chadmin')).toBeNull()
})

test('single sign-on back: the panel’s Google sign-in signs the web app in; its sign-out, out', async () => {
  const signedIn = await harness.adminSignIn({ sub: ADMIN.googleSub, email: ADMIN.email })
  const line = signedIn.setCookie.split('\n').find((entry) => entry.startsWith('__Secure-chweb=')) ?? ''
  expect(line).toMatch(/Path=\/api\/sync\/member(;|$)/)
  expect(line).toMatch(/Max-Age=43200/)
  const web = line.split(';')[0]
  const renewed = (await (await refresh(web)).json()) as Renewed
  expect(renewed).toMatchObject({ email: ADMIN.email, superAdmin: true })

  const { csrfToken } = (await (await harness.adminApi('/session', { cookie: signedIn.cookie })).json()) as {
    csrfToken: string
  }
  const out = await harness.adminApi('/sign-out', { method: 'POST', body: {}, cookie: signedIn.cookie, csrf: csrfToken })
  expect(out.status).toBe(200)
  expect(cookieLine(out, '__Secure-chweb')).toMatch(/Path=\/api\/sync\/member/)
  expect(cookieLine(out, '__Secure-chweb')).toMatch(/Max-Age=0/)
})
