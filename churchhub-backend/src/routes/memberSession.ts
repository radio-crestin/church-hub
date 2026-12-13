import { type Context, Hono } from 'hono'
import { accountsOf } from '../accounts/accountsOf'
import { type LiveSession, readLiveSession } from '../accounts/readLiveSession'
import { deletePanelCookie, setPanelCookie } from '../admin/adminCookies'
import {
  ADMIN_SESSION_TTL_SECONDS,
  createAdminSession,
  SESSION_COOKIE,
} from '../admin/adminSession'
import { isPanelRequest } from '../admin/isPanelRequest'
import { openAuditLog } from '../admin/openAuditLog'
import { panelPathOnThisBase } from '../admin/panelPathOnThisBase'
import { readBackupSettings } from '../backup/backupSettings'
import { isAllowedOrigin } from '../middleware/security'
import { handleSyncError } from '../sync/handleSyncError'
import { endWebSessions } from '../sync/members/webSessionGeneration'
import { createTicket } from '../sync/owner/ownerTicket'
import { createSyncStore } from '../sync/state/createSyncStore'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { clientIp } from '../utils/clientIp'

type SessionContext = Context<{ Bindings: Bindings }>

/**
 * The web app's sign-in, kept: the session better-auth set in this browser
 * when the person signed in (an encrypted HttpOnly cookie on this base's
 * routes), which every visit trades for a fresh hour-long member ticket
 * (`chm_`, a super admin's `chma_`), kept in the page's memory only. So
 * nobody signs in on every visit, while the member routes still take
 * nothing but tickets. Those tickets work on the member routes only: the
 * owner's routes (recover, reset, transfer, the church's profile…) take a
 * fresh sign-in's. A session lasts 30 days from the sign-in, a super
 * admin's (a Google sign-in on the allowlist) 12 hours, never extended.
 * Signing out ends every session of the account (webSessionGeneration).
 * The admin panel's own page renews its session here too (single sign-on).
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
async function signInPanel(c: SessionContext, { session }: LiveSession) {
  const panelPath = panelPathOnThisBase(c.env)
  if (!panelPath || !isPanelRequest(c, panelPath)) return
  const admin = { sub: session.subject, email: session.email }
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
async function renew(c: SessionContext, live: LiveSession, secret: string) {
  const { session, superAdmin, endsAt } = live
  const { ticket, expiresAt } = await createTicket(
    superAdmin ? 'memberAdmin' : 'member',
    { subject: session.subject, email: session.email },
    secret,
    undefined,
    endsAt
  )
  if (superAdmin) await signInPanel(c, live)
  return { email: session.email, superAdmin, ticket, expiresAt, sessionExpiresAt: endsAt }
}

/** Takes this browser's session away: better-auth's cookies, expired, on the answer. */
async function clearSession(c: SessionContext) {
  const cleared = await accountsOf(c.env, c.req.url).signOut(c.req.raw)
  for (const cookie of cleared.getSetCookie()) c.header('Set-Cookie', cookie, { append: true })
}

/** A fresh ticket from this browser's session, while it lasts and the account hasn't signed out since. */
async function refreshSession(c: SessionContext) {
  requireOwnOrigin(c)
  await limit(c)
  const live = await readLiveSession(c.env, c.req.raw)
  if (!live) {
    await clearSession(c)
    return c.json({ error: 'Sign in again', code: 'no_session' }, 401)
  }
  return c.json(await renew(c, live, createSyncStore(c.env).secret))
}

/** POST /sync/member/session/refresh (the session cookie): a fresh ticket. */
memberSession.post('/sync/member/session/refresh', refreshSession)

/**
 * POST /sync/member/session: where a web app released before better-auth,
 * still cached in a browser, posts its ticket once signed in. Its ticket
 * proves nothing here: the session the sign-in just left answers, as a
 * refresh.
 */
memberSession.post('/sync/member/session', refreshSession)

/**
 * DELETE /sync/member/session: sign out, here and wherever else the
 * account's sessions are (and out of the panel on the same base).
 */
memberSession.delete('/sync/member/session', async (c) => {
  requireOwnOrigin(c)
  await limit(c)
  const session = await accountsOf(c.env, c.req.url).readSession(c.req.raw)
  if (session) await endWebSessions(createSyncStore(c.env), session.email)
  const panelPath = panelPathOnThisBase(c.env)
  if (panelPath) deletePanelCookie(c, SESSION_COOKIE, panelPath)
  await clearSession(c)
  return c.json({ signedOut: true })
})

export default memberSession
