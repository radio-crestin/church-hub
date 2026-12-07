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
 * a member's for 30 days, never extended; those tickets work on the member
 * routes only, never on the owner's. Signing out ends every session of the
 * account, a copied cookie too. On the hub the admin panel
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
  expect(first.ticket.startsWith('chm_')).toBe(true)

  // A later visit: a fresh member ticket, no Google.
  const later = await refresh(cookie)
  expect(later.status).toBe(200)
  const renewed = (await later.json()) as Renewed
  expect(renewed.superAdmin).toBe(false)
  expect(await verifyTicket('member', renewed.ticket, SYNC_SECRET)).toEqual(MEMBER)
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
  expect(((await response.json()) as Renewed).ticket.startsWith('chma_')).toBe(true)

  // Two hours on, the first ticket expired: a new admin ticket, silently.
  setSystemTime(new Date(Date.now() + 2 * HOUR))
  const renewed = (await (await refresh(cookie)).json()) as Renewed
  expect(renewed.superAdmin).toBe(true)
  expect(await verifyTicket('memberAdmin', renewed.ticket, SYNC_SECRET)).toEqual(ADMIN)

  // Off the allowlist: the same session gives a member's ticket only.
  const offList = { ...harness.env, ADMIN_EMAILS: 'someone.else@example.com' }
  const demoted = (await (await refresh(cookie, { Origin: WEB }, offList)).json()) as Renewed
  expect(demoted.superAdmin).toBe(false)
  expect(demoted.ticket.startsWith('chm_')).toBe(true)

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
  // A copy of the web app's cookie kept elsewhere ends with it.
  expect((await refresh(web)).status).toBe(401)
})

/** A later visit's renewed ticket. */
async function renewedTicket(cookie: string | null) {
  const response = await refresh(cookie)
  expect(response.status).toBe(200)
  return (await response.json()) as Renewed
}

const withTicket = (ticket: string, init: RequestInit = {}) => ({
  ...init,
  headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${ticket}`, 'Content-Type': 'application/json' },
})

/** Every route that takes the owner's proof, called with `ticket`. */
const ownerOnlyCalls = (ticket: string) => [
  ['GET /sync/owner/churches', request('/sync/owner/churches', withTicket(ticket))],
  ...['recover', 'reset', 'accept'].map((action) => [
    `POST ${action}`,
    request(`/sync/owner/churches/church-1/${action}`, withTicket(ticket, {
      method: 'POST',
      headers: { 'X-Church-Hub-Installation': 'install-1', 'X-Church-Hub-Installation-Name': 'PC' },
    })),
  ]),
  ['POST transfer', request('/sync/owner/churches/church-1/transfer', withTicket(ticket, {
    method: 'POST',
    body: JSON.stringify({ email: 'new.owner@example.com' }),
  }))],
  ['PUT profile', request('/sync/owner/churches/church-1/profile', withTicket(ticket, {
    method: 'PUT',
    body: JSON.stringify({ name: 'Church', city: 'City', country: 'RO' }),
  }))],
  ['POST /sync/churches', request('/sync/churches', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Church', ownerTicket: ticket }),
  })],
  ['POST claim', request('/sync/churches/church-1/owner', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ownerTicket: ticket }),
  })],
  ['GET curator', request('/sync/libraries/church-hub/curator', withTicket(ticket))],
  ['POST /sync/member/session', request('/sync/member/session', withTicket(ticket, {
    method: 'POST',
    headers: { Origin: WEB },
  }))],
] as const

test('a session’s tickets work on the member routes only: the owner’s routes refuse them', async () => {
  for (const [account, kind] of [[MEMBER, 'owner'], [ADMIN, 'admin']] as const) {
    const { cookie } = await signIn(account, kind)
    const { ticket } = await renewedTicket(cookie)
    expect((await request('/sync/member/churches', withTicket(ticket))).status).toBe(200)
    for (const [name, call] of ownerOnlyCalls(ticket)) {
      const refused = await call
      const { code } = (await refused.json()) as { code: string }
      expect(`${name}: ${refused.status} ${code}`).toBe(`${name}: 401 owner_unauthorized`)
    }
    // Nor the panel's API, which takes its own cookie only.
    expect((await request('/admin/api/session', withTicket(ticket))).status).toBe(403)
  }
  // A Google sign-in's owner ticket still is the owner's proof (released desktop apps).
  const { ticket } = await createTicket('owner', MEMBER, SYNC_SECRET)
  expect((await request('/sync/owner/churches', withTicket(ticket))).status).toBe(200)
})

test('signing out ends every session of the account: other browsers’ and copied cookies too', async () => {
  const here = await signIn(MEMBER, 'owner')
  const elsewhere = await signIn(MEMBER, 'owner')
  const someoneElse = await signIn(ADMIN, 'owner')
  const copied = here.cookie

  const out = await request('/sync/member/session', {
    method: 'DELETE',
    headers: { Origin: WEB, Cookie: here.cookie ?? '' },
  })
  expect(out.status).toBe(200)
  for (const cookie of [here.cookie, copied, elsewhere.cookie]) {
    const refused = await refresh(cookie)
    expect(refused.status).toBe(401)
    expect(((await refused.json()) as { code: string }).code).toBe('no_session')
  }
  // Another account's session goes on.
  expect((await refresh(someoneElse.cookie)).status).toBe(200)
  // A new Google sign-in starts a session that renews again.
  const again = await signIn(MEMBER, 'owner')
  expect((await refresh(again.cookie)).status).toBe(200)
  // And signing out again ends that one.
  await request('/sync/member/session', { method: 'DELETE', headers: { Origin: WEB, Cookie: again.cookie ?? '' } })
  expect((await refresh(again.cookie)).status).toBe(401)
})

test('a session ends at a fixed time: renewing never extends it, nor makes another', async () => {
  const { response, cookie } = await signIn(MEMBER, 'owner')
  const { sessionExpiresAt } = (await response.json()) as Renewed
  // Renewed every day for a month: the same end, every ticket within it.
  for (let day = 1; day <= 29; day++) {
    setSystemTime(new Date(Date.now() + 24 * HOUR))
    const renewed = await renewedTicket(cookie)
    expect(renewed.sessionExpiresAt).toBe(sessionExpiresAt)
    expect(renewed.expiresAt).toBeLessThanOrEqual(sessionExpiresAt)
    // A renewed ticket starts no session of its own.
    const another = await request('/sync/member/session', withTicket(renewed.ticket, { method: 'POST', headers: { Origin: WEB } }))
    expect(another.status).toBe(401)
    expect(cookieLine(another, '__Secure-chweb')).toBeNull()
  }
  // Half an hour before the end, the ticket ends with the session.
  setSystemTime(new Date(sessionExpiresAt * 1000 - HOUR / 2))
  expect((await renewedTicket(cookie)).expiresAt).toBe(sessionExpiresAt)
  // Then: Google again.
  setSystemTime(new Date(sessionExpiresAt * 1000 + 1000))
  expect((await refresh(cookie)).status).toBe(401)
})
