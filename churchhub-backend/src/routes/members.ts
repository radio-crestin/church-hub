import { type Context, Hono } from 'hono'
import { adminPublicBase } from '../admin/adminPublicBase'
import { openAuditLog } from '../admin/openAuditLog'
import { parseProfileInput } from '../churchProfile/parseProfileInput'
import { compactAfter } from '../sync/compactAfter'
import { handleSyncError } from '../sync/handleSyncError'
import { foundChurch } from '../sync/members/foundChurch'
import { readJsonBody } from '../sync/readJsonBody'
import { foldText } from '../sync/members/foldText'
import { listChurchDirectory } from '../sync/members/listChurchDirectory'
import { listSharedLibraries } from '../sync/members/listSharedLibraries'
import type { MemberChurch } from '../sync/members/describeChurch'
import { memberChurches } from '../sync/members/memberChurches'
import { type OpenAudit, openMemberDevice } from '../sync/members/openMemberDevice'
import { ticketFromHeader } from '../sync/owner/ownerTicket'
import { verifyMemberTicket } from '../sync/members/verifyMemberTicket'
import { createSyncStore } from '../sync/state/createSyncStore'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { clientIp } from '../utils/clientIp'
import { debugTimer } from '../utils/debugTimer'
import { publicBaseUrl } from '../utils/publicBaseUrl'

type MemberContext = Context<{ Bindings: Bindings }>

/** A page's cursor: a church or library id, as the last page returned it. */
const CURSOR = /^[A-Za-z0-9_-]{1,128}$/
const MAX_QUERY_LENGTH = 100

/**
 * A church's users on the web app: signed in with Google (the same sign-in
 * as the owner's), they list the churches where their email is a user's
 * and open one in this browser, with the ticket the web app's kept sign-in
 * renews (`Authorization: Bearer chm_…`; the Google sign-in's `cho_…` works
 * too). A Church Hub super admin (the admin panel's allowlist, ADMIN_EMAILS
 * / ADMIN_GOOGLE_SUBS), signed in with an admin ticket (`cha_…`, which only
 * the web app's sign-in page gets, or the `chma_…` its kept sign-in renews;
 * the allowlist checked again on every call), lists every church and
 * shared library too, and opens any church as its super admin, written to
 * the admin audit log. With a member's ticket, the same account is only a
 * member. None of these routes is the owner's: those take a fresh Google
 * sign-in's owner ticket only (verifyMemberTicket, ownerTicket.ts).
 */
const members = new Hono<{ Bindings: Bindings }>()
members.onError(handleSyncError)

async function signedIn(c: MemberContext) {
  if (c.env.PUBLIC_RATE_LIMITER) {
    const { success } = await c.env.PUBLIC_RATE_LIMITER.limit({
      key: `member:${clientIp(c)}`,
    })
    if (!success) throw new SyncError(429, 'rate_limited', 'Too many requests')
  }
  const store = createSyncStore(c.env)
  // Tickets are only ever issued for a Google-verified email (ownerSignIn).
  const { account, superAdmin } = await verifyMemberTicket(
    c.env,
    ticketFromHeader(c.req.header('Authorization')),
    store.secret
  )
  return { store, account, superAdmin }
}

function readCursor(c: MemberContext): string | null {
  const cursor = c.req.query('cursor') || null
  if (cursor !== null && !CURSOR.test(cursor)) {
    throw new SyncError(400, 'invalid_request', 'Invalid cursor')
  }
  return cursor
}

/** The admin audit log, opened only when an admin opens a church (503 when it isn't configured). */
const adminAudit = (env: Bindings): OpenAudit => () => openAuditLog(env)

/** The admin's own churches a search keeps: by name, address or place. */
const matches = (query: string) => (church: MemberChurch) =>
  foldText([church.name, church.slug, church.city, church.country].join(' ')).includes(
    foldText(query.trim())
  )

/**
 * GET /sync/member/churches: the churches this account may open. For a
 * super admin, then every other church, a page at a time (`cursor`),
 * searchable (`query`).
 */
members.get('/sync/member/churches', async (c) => {
  const timer = debugTimer(c.env, 'GET /sync/member/churches')
  const { store, account, superAdmin } = await signedIn(c)
  const query = (c.req.query('query') ?? '').slice(0, MAX_QUERY_LENGTH)
  const cursor = superAdmin ? readCursor(c) : null
  // The account's own churches and the directory are read side by side.
  const [own, directory] = await Promise.all([
    memberChurches(store, account).finally(() => timer.mark('own churches')),
    superAdmin
      ? listChurchDirectory(store, { cursor, query }).finally(() => timer.mark('directory'))
      : null,
  ])
  timer.done()
  if (!directory) {
    return c.json({
      email: account.email,
      superAdmin,
      adminPanelUrl: null,
      churches: own,
      nextCursor: null,
    })
  }
  const ownIds = new Set(own.map((church) => church.churchId))
  const panelBase = adminPublicBase(c.env)
  return c.json({
    email: account.email,
    superAdmin,
    adminPanelUrl: panelBase && `${panelBase}/admin`,
    churches: [
      ...(cursor ? [] : own.filter(matches(query))),
      ...directory.churches.filter((church) => !ownIds.has(church.churchId)),
    ],
    nextCursor: directory.nextCursor,
  })
})

/** POST /sync/member/churches/:churchId/devices: this browser joins as the account's user (or, for a super admin, the church's). */
members.post('/sync/member/churches/:churchId/devices', async (c) => {
  const timer = debugTimer(c.env, 'POST /sync/member/churches/:churchId/devices')
  const { store, account, superAdmin } = await signedIn(c)
  const device = await openMemberDevice(
    store,
    c.req.param('churchId'),
    account,
    superAdmin ? { audit: adminAudit(c.env) } : null,
    publicBaseUrl(c.env, c.req.url),
    timer
  )
  timer.done()
  return c.json(device, 201)
})

/**
 * POST /sync/member/churches { name, city, country, userName }: the
 * signed-in account founds a church on the web app (foundChurch) and this
 * browser joins it as its super admin. Guarded like registering a church
 * from a PC (SYNC_RATE_LIMITER, per IP).
 */
members.post('/sync/member/churches', async (c) => {
  if (c.env.SYNC_RATE_LIMITER) {
    const { success } = await c.env.SYNC_RATE_LIMITER.limit({ key: `sync-register:${clientIp(c)}` })
    if (!success) throw new SyncError(429, 'rate_limited', 'Too many requests')
  }
  const { store, account } = await signedIn(c)
  const body = await readJsonBody(c)
  const profile = parseProfileInput({ ...(body as object), slug: undefined })
  const userName = typeof (body as { userName?: unknown })?.userName === 'string'
    ? (body as { userName: string }).userName.trim().replace(/\s+/g, ' ')
    : ''
  if (!userName || userName.length > 80) {
    throw new SyncError(400, 'invalid_request', 'A userName of 1-80 characters is required')
  }
  const base = publicBaseUrl(c.env, c.req.url)
  const founded = await foundChurch(store, account, { profile, userName }, compactAfter(c.env), base)
  return c.json(founded, 201)
})

/** GET /sync/member/libraries: every shared song library, for a super admin only. */
members.get('/sync/member/libraries', async (c) => {
  const { store, superAdmin } = await signedIn(c)
  if (!superAdmin) {
    throw new SyncError(403, 'not_admin', 'Only Church Hub admins see every library')
  }
  return c.json(await listSharedLibraries(store, readCursor(c)))
})

export default members
