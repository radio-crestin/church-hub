import { type Context, Hono } from 'hono'
import { deletePanelCookie, setPanelCookie } from '../admin/adminCookies'
import { isAllowedAdmin } from '../admin/adminAllowlist'
import {
  ADMIN_SESSION_TTL_SECONDS,
  createAdminSession,
  SESSION_COOKIE,
} from '../admin/adminSession'
import { isPanelRequest } from '../admin/isPanelRequest'
import { openAuditLog } from '../admin/openAuditLog'
import { readBackupSettings } from '../backup/backupSettings'
import { isAllowedOrigin } from '../middleware/security'
import { handleSyncError } from '../sync/handleSyncError'
import { verifyAdminTicket } from '../sync/owner/adminTicket'
import { createTicket, ticketFromHeader, ticketKind, verifyOwnerTicket } from '../sync/owner/ownerTicket'
import {
  createWebSession,
  readLiveWebSession,
  readWebSession,
  type WebSession,
} from '../sync/members/webSession'
import { endWebSessions } from '../sync/members/webSessionGeneration'
import {
  deleteWebSessionCookie,
  panelPathOnThisBase,
  readWebSessionCookie,
  setWebSessionCookie,
} from '../sync/members/webSessionCookie'
import { createSyncStore } from '../sync/state/createSyncStore'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { clientIp } from '../utils/clientIp'

type SessionContext = Context<{ Bindings: Bindings }>

/**
 * The web app's sign-in, kept: after Google, the web app trades its ticket
 * for an HttpOnly cookie (`__Secure-chweb`, SameSite=Strict, scoped to
 * the member routes' path), which later visits trade for a fresh hour-long
 * member ticket (`chm_`, a super admin's `chma_`), kept in the page's
 * memory only. So nobody signs in with Google on every visit, while the
 * member routes still take nothing but tickets. Those tickets work on the
 * member routes only: the owner's routes (recover, reset, transfer, the
 * church's profile…) take a fresh Google sign-in's, and so does starting a
 * session, so a session never makes another. A member's session lasts 30
 * days from the Google sign-in; a super admin's 12 hours, an admin ticket
 * minted only while the account is on the allowlist. Signing out ends
 * every session of the account (webSessionGeneration). The admin panel's
 * own page renews its session here too (single sign-on).
 */
const memberSession = new Hono<{ Bindings: Bindings }>()
memberSession.onError(handleSyncError)

async function limit(c: SessionContext) {
  const limiter = c.env.PUBLIC_RATE_LIMITER
  if (limiter && !(await limiter.limit({ key: `member:${clientIp(c)}` })).success) {
    throw new SyncError(429, 'rate_limited', 'Too many requests')
  }
}

/**
 * A call only this service's own pages and the web app may make with the
 * cookie: its Origin is an allowed web app's or this base's own. (Other
 * sites' requests never carry the Strict cookie; this also refuses a
 * sibling host of the same site.)
 */
function requireOwnOrigin(c: SessionContext) {
  const origin = c.req.header('Origin')
  const own = new URL(c.env.PUBLIC_BASE_URL ?? c.req.url).origin
  if (origin !== own && !isAllowedOrigin(origin, c.env.ALLOWED_ORIGINS)) {
    throw new SyncError(403, 'forbidden_origin', 'Not allowed from this page')
  }
}

/**
 * Gives the admin panel's page a session when it asks (its own request,
 * on the base it is served on) for an account still on the allowlist,
 * written to the audit log like a sign-in.
 */
async function signInPanel(c: SessionContext, session: WebSession) {
  const panelPath = panelPathOnThisBase(c.env)
  if (!panelPath || !isPanelRequest(c, panelPath)) return
  const admin = { sub: session.sub, email: session.email }
  const { secret } = readBackupSettings(c.env)
  await openAuditLog(c.env)({
    at: Date.now(),
    admin: admin.email,
    action: 'sign_in',
    target: null,
    status: 200,
    after: { via: 'web_session' },
  })
  setPanelCookie(
    c,
    SESSION_COOKIE,
    await createAdminSession(admin, secret),
    'Strict',
    ADMIN_SESSION_TTL_SECONDS,
    panelPath
  )
}

/**
 * What the page gets: the account, and a fresh ticket for the member
 * routes, ending with the session at the latest.
 */
async function renew(c: SessionContext, session: WebSession, secret: string) {
  const identity = { googleSub: session.sub, email: session.email }
  const superAdmin = session.admin && isAllowedAdmin(c.env, session)
  const { ticket, expiresAt } = await createTicket(
    superAdmin ? 'memberAdmin' : 'member',
    identity,
    secret,
    undefined,
    session.exp
  )
  if (superAdmin) await signInPanel(c, session)
  return {
    email: session.email,
    superAdmin,
    ticket,
    expiresAt,
    sessionExpiresAt: session.exp,
  }
}

/**
 * POST /sync/member/session (Bearer cho_/cha_ from the Google sign-in, never
 * a ticket a session renewed): keep this browser signed in; a super
 * admin's session only with an admin ticket.
 */
memberSession.post('/sync/member/session', async (c) => {
  await limit(c)
  const store = createSyncStore(c.env)
  const ticket = ticketFromHeader(c.req.header('Authorization'))
  const admin = ticketKind(ticket) === 'admin'
  const account = admin
    ? await verifyAdminTicket(c.env, ticket, store.secret)
    : await verifyOwnerTicket(ticket, store.secret)
  const { token, session } = await createWebSession(store, account, admin)
  setWebSessionCookie(c, token, session.exp - Math.floor(Date.now() / 1000))
  return c.json(await renew(c, session, store.secret), 201)
})

/**
 * POST /sync/member/session/refresh (the cookie): a fresh ticket, while the
 * session lasts and the account hasn't signed out since.
 */
memberSession.post('/sync/member/session/refresh', async (c) => {
  requireOwnOrigin(c)
  await limit(c)
  const store = createSyncStore(c.env)
  const session = await readLiveWebSession(store, readWebSessionCookie(c))
  if (!session) {
    deleteWebSessionCookie(c)
    throw new SyncError(401, 'no_session', 'Sign in with Google again')
  }
  return c.json(await renew(c, session, store.secret))
})

/**
 * DELETE /sync/member/session: sign out, here and wherever else the
 * account's web sessions are (and out of the panel on the same base).
 */
memberSession.delete('/sync/member/session', async (c) => {
  requireOwnOrigin(c)
  await limit(c)
  const store = createSyncStore(c.env)
  const session = await readWebSession(readWebSessionCookie(c), store.secret)
  if (session) await endWebSessions(store, session.sub)
  deleteWebSessionCookie(c)
  const panelPath = panelPathOnThisBase(c.env)
  if (panelPath) deletePanelCookie(c, SESSION_COOKIE, panelPath)
  return c.json({ signedOut: true })
})

export default memberSession
