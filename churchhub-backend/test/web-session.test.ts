import { afterEach, beforeEach, expect, setSystemTime, test } from 'bun:test'
import adminApp from '../src/admin/adminApp'
import { readAudit } from '../src/admin/auditLog'
import { readBackupSettings } from '../src/backup/backupSettings'
import { createBackupBucket } from '../src/backup/storage/createBackupBucket'
import app from '../src/index'
import { createHubFetch } from '../src/node/createHubFetch'
import cdn from '../src/routes/cdn'
import type { Accounts } from '../src/accounts/Accounts'
import { createAccounts } from '../src/accounts/createAccounts'
import { createTicket, verifyTicket } from '../src/sync/owner/ownerTicket'
import type { Bindings } from '../src/types'
import { BackupHarness, backupEnv } from './support/backupHarness'
import { memoryKv } from './support/memoryKv'

/**
 * The web app's sign-in, kept (routes/memberSession.ts): a sign-in leaves
 * better-auth's session in the browser (HttpOnly cookies on the base's
 * routes), and every visit trades it for a fresh hour-long ticket, an
 * admin's only for a Google sign-in on the allowlist and for 12 hours, a
 * member's for 30 days, never extended; those tickets work on the member
 * routes only, never on the owner's. Signing out ends every session of the
 * account, a copied cookie too. On the hub the admin panel shares the
 * sign-in both ways: the panel's page gets its session from the web app's,
 * and the panel's own Google sign-in is the web app's.
 * Run with `bun test` from churchhub-backend/.
 */
const HUB = 'https://hub.test/api'
const WEB = 'https://hub.test'
const SYNC_SECRET = 'test-sync-secret'
const ADMIN = { subject: 'sub-admin', email: 'admin@example.com' }
const MEMBER = { subject: 'sub-member', email: 'singer@example.com' }
const allow = { limit: async () => ({ success: true }) }
const HOUR = 60 * 60 * 1000

const hubFetch = createHubFetch({ api: app, cdn, admin: adminApp })
let harness: BackupHarness

beforeEach(() => {
  harness = new BackupHarness(
    backupEnv({
      SYNC_SECRET,
      SIGNALING_KV: memoryKv() as unknown as KVNamespace,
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

const SESSION = '__Secure-church-hub.session_token'

/** The web app's sign-in through Google, followed by a browser: the session cookies it then holds. */
async function signIn(account: typeof ADMIN) {
  const start = await request(
    `/sync/owner/sign-in?${new URLSearchParams({ returnUrl: 'https://web.test/login', nonce: crypto.randomUUID() })}`
  )
  const { signedIn, cookie, next } = await harness.throughGoogle(
    start,
    { sub: account.subject, email: account.email },
    (followed) => hubFetch(followed, harness.env)
  )
  expect(next.status).toBe(302)
  return { signedIn, cookie }
}

/** A later visit of the web app (or the panel's page, with its headers). */
const refresh = (cookie: string | null, headers: Record<string, string> = { Origin: WEB }, env?: Bindings) =>
  request(
    '/sync/member/session/refresh',
    { method: 'POST', headers: { ...headers, ...(cookie && { Cookie: cookie }) } },
    env
  )

const asPanel = { Host: 'hub.test', Origin: WEB, Referer: `${HUB}/admin`, 'Sec-Fetch-Site': 'same-origin' }

test('a member signs in once: the session cookie is HttpOnly, Lax and only for the base’s routes', async () => {
  const { signedIn, cookie } = await signIn(MEMBER)
  const line = cookieLine(signedIn, SESSION) ?? ''
  expect(line).toMatch(/Path=\/api(;|$)/)
  expect(line).toMatch(/HttpOnly/)
  expect(line).toMatch(/Secure/)
  expect(line).toMatch(/SameSite=Lax/)

  // Every visit: a fresh member ticket, no Google.
  const later = await refresh(cookie)
  expect(later.status).toBe(200)
  const renewed = (await later.json()) as Renewed
  expect(renewed).toMatchObject({ email: MEMBER.email, superAdmin: false })
  expect(await verifyTicket('member', renewed.ticket, SYNC_SECRET)).toEqual(MEMBER)
  // The cookie is no credential on the member routes themselves.
  const listed = await request('/sync/member/churches', { headers: { Cookie: cookie } })
  expect(listed.status).toBe(401)
})

test('a web app released before better-auth posts its ticket once signed in: the session answers it, never the ticket', async () => {
  const { cookie } = await signIn(MEMBER)
  const released = (session: string | null) =>
    request('/sync/member/session', {
      method: 'POST',
      headers: { Origin: WEB, Authorization: 'Bearer cho_anything.00', ...(session && { Cookie: session }) },
    })
  const answered = await released(cookie)
  expect(answered.status).toBe(200)
  const renewed = (await answered.json()) as Renewed
  expect(await verifyTicket('member', renewed.ticket, SYNC_SECRET)).toEqual(MEMBER)
  expect((await released(null)).status).toBe(401)
})

test('the church PC’s sign-in leaves its browser no session: none to renew, and the finish takes it away', async () => {
  const start = await request(
    `/sync/owner/sign-in?${new URLSearchParams({ returnUrl: 'http://localhost:4100/api/sync/cloud/owner/callback', nonce: crypto.randomUUID() })}`
  )
  const { cookie, next } = await harness.throughGoogle(
    start,
    { sub: ADMIN.subject, email: ADMIN.email },
    (followed) => hubFetch(followed, harness.env)
  )
  // The PC gets its tickets in the answer, as before better-auth.
  expect(new URL(next.headers.get('Location') ?? '').searchParams.get('ticket')).toMatch(/^cho_/)
  // Its session, even before the finish takes it away, renews nothing: no member ticket, no panel.
  expect((await refresh(cookie)).status).toBe(401)
  expect((await refresh(cookie, asPanel)).status).toBe(401)
  expect(cookieLine(next, SESSION)).toMatch(/Max-Age=0/)
})

test('a session names the login that just signed in, never another login of the same email', async () => {
  // One better-auth for the base, kept, as the server keeps it (accountsFor).
  const kept = new Map<string, Accounts>()
  harness.env.ACCOUNTS = (env, base) => {
    if (!kept.has(base)) kept.set(base, createAccounts(env, base))
    return kept.get(base) as Accounts
  }
  const signInAs = async (sub: string) => {
    const start = await request(
      `/sync/owner/sign-in?${new URLSearchParams({ returnUrl: 'http://localhost:4100/api/sync/cloud/owner/callback', nonce: crypto.randomUUID() })}`
    )
    const { next } = await harness.throughGoogle(start, { sub, email: 'two.logins@example.com' }, (followed) =>
      hubFetch(followed, harness.env)
    )
    const ticket = new URL(next.headers.get('Location') ?? '').searchParams.get('ticket') ?? ''
    return (await verifyTicket('owner', ticket, SYNC_SECRET)).subject
  }
  expect(await signInAs('google-first')).toBe('google-first')
  expect(await signInAs('google-second')).toBe('google-second')
  expect(await signInAs('google-first')).toBe('google-first')
})

test('only the web app and the service’s own pages may use the cookie', async () => {
  const { cookie } = await signIn(MEMBER)
  expect((await refresh(cookie, {})).status).toBe(403)
  expect((await refresh(cookie, { Origin: 'https://evil.test' })).status).toBe(403)
  expect((await refresh(cookie, { Origin: 'https://other.hub.test' })).status).toBe(403)
  expect((await refresh(cookie, { Origin: 'https://web.test' })).status).toBe(200)
  expect((await refresh(cookie, { Origin: WEB })).status).toBe(200)
})

test('no session, a forged one or an ended one: sign in again', async () => {
  expect((await refresh(null)).status).toBe(401)
  expect((await refresh(`${SESSION}=forged.00`)).status).toBe(401)

  const { cookie } = await signIn(MEMBER)
  setSystemTime(new Date(Date.now() + 29 * 24 * HOUR))
  expect((await refresh(cookie)).status).toBe(200)
  setSystemTime(new Date(Date.now() + 2 * 24 * HOUR))
  const ended = await refresh(cookie)
  expect(ended.status).toBe(401)
  expect(((await ended.json()) as { code: string }).code).toBe('no_session')
  expect(cookieLine(ended, SESSION)).toMatch(/Max-Age=0/)
})

test('signing out ends it, here and in the panel on the same host', async () => {
  const { cookie } = await signIn(MEMBER)
  const out = await request('/sync/member/session', { method: 'DELETE', headers: { Origin: WEB, Cookie: cookie } })
  expect(out.status).toBe(200)
  expect(cookieLine(out, SESSION)).toMatch(/Max-Age=0/)
  expect(cookieLine(out, '__Secure-chadmin')).toMatch(/Path=\/api\/admin/)
  // From another site, refused.
  expect((await request('/sync/member/session', { method: 'DELETE', headers: { Origin: 'https://evil.test' } })).status).toBe(403)
})

test('a super admin’s session: admin tickets renewed hourly while on the allowlist, for 12 hours', async () => {
  const { cookie } = await signIn(ADMIN)
  const first = (await (await refresh(cookie)).json()) as Renewed
  expect(first.ticket.startsWith('chma_')).toBe(true)
  expect(first.sessionExpiresAt - Date.now() / 1000).toBeLessThanOrEqual(12 * 3600)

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
  const { cookie } = await signIn(ADMIN)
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
  const member = await signIn(MEMBER)
  expect(cookieLine(await refresh(member.cookie, asPanel), '__Secure-chadmin')).toBeNull()
  const offList = { ...harness.env, ADMIN_EMAILS: 'someone.else@example.com' }
  expect(cookieLine(await refresh(cookie, asPanel, offList), '__Secure-chadmin')).toBeNull()
})

test('single sign-on back: the panel’s Google sign-in is the web app’s; its sign-out, out', async () => {
  const signedIn = await harness.adminSignIn({ sub: ADMIN.subject, email: ADMIN.email })
  expect(signedIn.status).toBe(200)
  const renewed = (await (await refresh(signedIn.webCookie)).json()) as Renewed
  expect(renewed).toMatchObject({ email: ADMIN.email, superAdmin: true })

  const { csrfToken } = (await (await harness.adminApi('/session', { cookie: signedIn.cookie })).json()) as {
    csrfToken: string
  }
  const out = await harness.adminApi('/sign-out', { method: 'POST', body: {}, cookie: signedIn.cookie, csrf: csrfToken })
  expect(out.status).toBe(200)
  expect(cookieLine(out, SESSION)).toMatch(/Max-Age=0/)
  // A copy of the web app's cookie kept elsewhere ends with it.
  expect((await refresh(signedIn.webCookie)).status).toBe(401)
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
] as const

test('a session’s tickets work on the member routes only: the owner’s routes refuse them', async () => {
  for (const account of [MEMBER, ADMIN]) {
    const { cookie } = await signIn(account)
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
  // A sign-in's owner ticket still is the owner's proof (released desktop apps).
  const { ticket } = await createTicket('owner', MEMBER, SYNC_SECRET)
  expect((await request('/sync/owner/churches', withTicket(ticket))).status).toBe(200)
})

test('signing out ends every session of the account: other browsers’ and copied cookies too', async () => {
  const here = await signIn(MEMBER)
  const elsewhere = await signIn(MEMBER)
  const someoneElse = await signIn(ADMIN)
  const copied = here.cookie

  const out = await request('/sync/member/session', {
    method: 'DELETE',
    headers: { Origin: WEB, Cookie: here.cookie },
  })
  expect(out.status).toBe(200)
  for (const cookie of [here.cookie, copied, elsewhere.cookie]) {
    const refused = await refresh(cookie)
    expect(refused.status).toBe(401)
    expect(((await refused.json()) as { code: string }).code).toBe('no_session')
  }
  // Another account's session goes on.
  expect((await refresh(someoneElse.cookie)).status).toBe(200)
  // A new sign-in starts a session that renews again.
  const again = await signIn(MEMBER)
  expect((await refresh(again.cookie)).status).toBe(200)
  // And signing out again ends that one.
  await request('/sync/member/session', { method: 'DELETE', headers: { Origin: WEB, Cookie: again.cookie } })
  expect((await refresh(again.cookie)).status).toBe(401)
})

test('a session ends at a fixed time: renewing never extends it', async () => {
  const { cookie } = await signIn(MEMBER)
  const { sessionExpiresAt } = await renewedTicket(cookie)
  // Renewed every day for a month: the same end, every ticket within it.
  for (let day = 1; day <= 29; day++) {
    setSystemTime(new Date(Date.now() + 24 * HOUR))
    const renewed = await renewedTicket(cookie)
    expect(renewed.sessionExpiresAt).toBe(sessionExpiresAt)
    expect(renewed.expiresAt).toBeLessThanOrEqual(sessionExpiresAt)
  }
  // Half an hour before the end, the ticket ends with the session.
  setSystemTime(new Date(sessionExpiresAt * 1000 - HOUR / 2))
  expect((await renewedTicket(cookie)).expiresAt).toBe(sessionExpiresAt)
  // Then: a sign-in again.
  setSystemTime(new Date(sessionExpiresAt * 1000 + 1000))
  expect((await refresh(cookie)).status).toBe(401)
})
