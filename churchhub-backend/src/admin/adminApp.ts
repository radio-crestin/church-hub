import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { secureHeaders } from 'hono/secure-headers'
import { accountsAt } from '../accounts/accountsOf'
import { ADMIN_CALLBACK_PATH, asGoogleCallback } from '../accounts/googleCallback'
import { readLiveSession } from '../accounts/readLiveSession'
import { isGoogleConfigured } from '../accounts/readAccountsSettings'
import { refuseFraming } from '../middleware/refuseFraming'
import type { AccountRecord } from '../backup/account/AccountRecord'
import { accountRecordKey } from '../backup/account/accountKeys'
import { readAccount, updateAccount } from '../backup/account/accountStore'
import { deleteAccount } from '../backup/account/deleteAccount'
import { publicBackup } from '../backup/account/publicBackup'
import { reconcileAccount } from '../backup/account/reconcileAccount'
import {
  readTombstone,
  TOMBSTONE_DAYS,
  TOMBSTONES_PREFIX,
  tombstoneKey,
} from '../backup/account/tombstone'
import { readBackupSettings } from '../backup/backupSettings'
import { handleBackupError } from '../backup/handleBackupError'
import { createBackupBucket } from '../backup/storage/createBackupBucket'
import { readJsonBody } from '../sync/readJsonBody'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { clientIp } from '../utils/clientIp'
import type { AdminContext, AdminEnv } from './AdminEnv'
import adminChurches from './adminChurchRoutes'
import adminDirectory from './adminDirectoryRoutes'
import adminFeedback from './adminFeedbackRoutes'
import adminLibrary from './adminLibraryRoutes'
import { isAllowedAdmin } from './adminAllowlist'
import { deletePanelCookie, readPanelCookie, setPanelCookie } from './adminCookies'
import { countAdminRefused, countAdminSignIn } from './adminMetrics'
import { adminPage } from './adminPage'
import {
  ADMIN_SESSION_TTL_SECONDS,
  SESSION_COOKIE,
  createAdminSession,
  csrfMatches,
  readAdminSession,
} from './adminSession'
import { type AuditEntry, appendAudit, readAudit } from './auditLog'
import { describeAccount } from './describeAccount'
import { isPanelRequest } from './isPanelRequest'
import { listAdminAccounts } from './listAdminAccounts'
import { panelBase } from './panelBase'
import { isPublicPanel } from './panelPath'
import { webAppUrl } from './webAppUrl'
import { endWebSessions } from '../sync/members/webSessionGeneration'
import { createSyncStore } from '../sync/state/createSyncStore'

/** The highest quota an admin may give one account. */
export const MAX_ADMIN_QUOTA_BYTES = 50 * 1024 * 1024 * 1024
const ACCOUNT_ID = /^[0-9a-f]{64}$/
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

const storage = (c: { env: Bindings }) => {
  const settings = readBackupSettings(c.env)
  return { settings, bucket: createBackupBucket(settings.bucket) }
}

/**
 * The admin panel of Church Hub Cloud: backup accounts, the Church Hub
 * Library's curation (adminLibraryRoutes) and the audit log. Served by the
 * Node runtime at /admin on its own listener (ADMIN_PORT,
 * adminListenerApp) and on one public base (ADMIN_PUBLIC_BASE,
 * createHubFetch), never on the Worker. Admins sign in with Google and
 * must be on the allowlist (ADMIN_GOOGLE_SUBS / ADMIN_EMAILS), checked on
 * every call; sessions last an hour in a cookie scoped to the panel's path
 * (adminCookies); every changing call needs the session's CSRF token and a
 * request from the panel's own page (isPanelRequest); every request counts
 * against the per-IP public rate limit (on a public base the panel refuses
 * to run without one); every call a signed-in admin makes is written to the
 * append-only audit log, while calls refused without one are only counted
 * (/metrics), so nobody can flood the log.
 */
const adminApp = new Hono<AdminEnv>()

adminApp.onError(handleBackupError)
// First, so even an early refusal is shown in no frame.
adminApp.use('*', refuseFraming())
adminApp.use('*', async (c, next) => {
  const limiter = c.env.PUBLIC_RATE_LIMITER
  if (!limiter && isPublicPanel(c.env)) {
    return c.json({ error: 'The admin panel needs a rate limiter', code: 'not_configured' }, 503)
  }
  if (limiter && !(await limiter.limit({ key: `admin:${clientIp(c)}` })).success) {
    return c.json({ error: 'Too many requests', code: 'rate_limited' }, 429)
  }
  await next()
})
adminApp.use(
  '*',
  secureHeaders({
    xFrameOptions: 'DENY',
    // Its own calls carry the page's path (isPanelRequest); no other site sees it.
    referrerPolicy: 'same-origin',
    strictTransportSecurity: false,
  })
)
adminApp.use(
  '/admin/*',
  bodyLimit({
    maxSize: 16 * 1024,
    onError: (c) => c.json({ error: 'Request is too large', code: 'too_large' }, 413),
  })
)
adminApp.use('/admin/*', async (c, next) => {
  await next()
  c.header('Cache-Control', 'no-store')
})

/** GET /admin: the panel (static: it reads everything through /admin/api). */
adminApp.get('/admin', (c) => {
  const nonce = crypto.randomUUID().replace(/-/g, '')
  c.header(
    'Content-Security-Policy',
    `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`
  )
  return c.html(adminPage(nonce))
})

/**
 * GET /admin/sign-in: to Google, through better-auth on the panel's base
 * (panelBase), back to /admin/finish. Super admins sign in with Google only.
 */
adminApp.get('/admin/sign-in', async (c) => {
  if (!isGoogleConfigured(c.env)) {
    throw new SyncError(503, 'not_configured', 'Google sign-in is not configured')
  }
  const base = panelBase(c.env, c.req.url)
  return accountsAt(c.env, base).startSocialSignIn('google', `${base}/admin/finish`)
})

/**
 * GET /admin/callback: Google's answer at the admin callback registered
 * before better-auth (the admin listener's ADMIN_REDIRECT_URI), handed on
 * to better-auth's callback on the panel's base.
 */
adminApp.get(ADMIN_CALLBACK_PATH, (c) =>
  accountsAt(c.env, panelBase(c.env, c.req.url)).handle(asGoogleCallback(c.req.raw))
)

/**
 * The finish's page: straight on to the panel (`../admin`, relative, so
 * under any base's prefix), which says in its own language what happened.
 */
const backToPanel = (url: string) =>
  `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${url}"><title>Church Hub</title><a href="${url}">Church Hub</a>`

/**
 * GET /admin/finish: back from Google. A super admin's live session (a
 * Google sign-in on the allowlist, within its 12 hours) gets the panel's
 * session cookie; the page then navigates to the panel itself, so the
 * Strict cookie is sent (it isn't on the redirect chain that started at
 * Google). The same sign-in is the web app's on the same base. Anyone
 * else is sent to the panel's sign-in (#refused).
 */
adminApp.get('/admin/finish', async (c) => {
  const { settings, bucket } = storage(c)
  const accounts = accountsAt(c.env, panelBase(c.env, c.req.url))
  const live = c.req.query('error') ? null : await readLiveSession(c.env, c.req.raw, accounts)
  const admin = live?.superAdmin ? { sub: live.session.subject, email: live.session.email } : null
  countAdminSignIn(admin ? 'success' : 'failure')
  if (!admin) {
    console.warn('[admin] sign-in refused: not a Google sign-in on the allowlist')
    return c.html(backToPanel('../admin#refused'), 403)
  }
  await appendAudit(bucket, {
    at: Date.now(),
    admin: admin.email,
    action: 'sign_in',
    target: null,
    status: 200,
  })
  setPanelCookie(
    c,
    SESSION_COOKIE,
    await createAdminSession(admin, settings.secret),
    'Strict',
    ADMIN_SESSION_TTL_SECONDS
  )
  return c.html(backToPanel('../admin'))
})

/**
 * Every /admin/api call: a live session of an allowlisted admin (else
 * 403, also when not signed in: counted, never audited); for changes, the
 * CSRF token and a request from the panel's page (else 403, audited). Then
 * the call is audited, with what the handler recorded as changed.
 */
adminApp.use('/admin/api/*', async (c, next) => {
  const { settings, bucket } = storage(c)
  const session = await readAdminSession(readPanelCookie(c, SESSION_COOKIE), settings.secret)
  const admin = session && isAllowedAdmin(c.env, session) ? session : null
  const entry = (status: number): AuditEntry => ({
    at: Date.now(),
    admin: admin?.email ?? null,
    action: `${c.req.method} ${c.req.path}`,
    target: c.req.path.match(/[0-9a-f]{64}/)?.[0] ?? null,
    status,
    ...c.get('audit'),
  })
  const refuse = async (code: string, message: string) => {
    await appendAudit(bucket, entry(403))
    return c.json({ error: message, code }, 403)
  }
  if (!admin) {
    countAdminRefused()
    return c.json({ error: 'Sign in as an admin', code: 'forbidden' }, 403)
  }
  if (
    MUTATING.has(c.req.method) &&
    (!csrfMatches(admin, c.req.header('X-CSRF-Token')) || !isPanelRequest(c))
  ) {
    return refuse('csrf', 'Missing or wrong CSRF token')
  }
  c.set('admin', admin)
  c.set('audit', {})
  try {
    await next()
  } finally {
    await appendAudit(bucket, entry(c.res.status))
  }
})

/** The account id in the path, and 404 unless the account exists. */
async function requireAccount(c: AdminContext) {
  const accountId = c.req.param('accountId') ?? ''
  if (!ACCOUNT_ID.test(accountId)) {
    throw new SyncError(400, 'invalid_request', 'Invalid account id')
  }
  const { bucket, settings } = storage(c)
  if (!(await bucket.get(accountRecordKey(accountId)))) {
    throw new SyncError(404, 'not_found', 'No such account')
  }
  return { accountId, bucket, settings }
}

/** Changes the account's record (CAS) and records its before/after in the audit. */
async function changeAccount<K extends keyof AccountRecord>(
  c: AdminContext,
  field: K,
  value: AccountRecord[K]
) {
  const { accountId, bucket, settings } = await requireAccount(c)
  const before = await updateAccount(bucket, accountId, (record) => {
    const previous = record[field]
    record[field] = value
    return previous
  })
  c.set('audit', { before: { [field]: before }, after: { [field]: value } })
  const { record } = await readAccount(bucket, accountId)
  return c.json(describeAccount(accountId, record, settings.limits))
}

adminApp.get('/admin/api/session', (c) => {
  const admin = c.get('admin')
  const { settings } = storage(c)
  return c.json({
    email: admin.email,
    csrfToken: admin.csrf,
    webAppUrl: webAppUrl(c.env, c.req.url),
    defaultQuotaBytes: settings.limits.quotaBytes,
    maxQuotaBytes: MAX_ADMIN_QUOTA_BYTES,
  })
})

/**
 * POST /admin/api/sign-out: out of the panel and of this browser's
 * sign-in; on a public base, of the web app too, in every browser
 * (webSessionGeneration).
 */
adminApp.post('/admin/api/sign-out', async (c) => {
  deletePanelCookie(c, SESSION_COOKIE)
  if (isPublicPanel(c.env)) await endWebSessions(createSyncStore(c.env), c.get('admin').email)
  const cleared = await accountsAt(c.env, panelBase(c.env, c.req.url)).signOut(c.req.raw)
  for (const cookie of cleared.getSetCookie()) c.header('Set-Cookie', cookie, { append: true })
  return c.json({ signedOut: true })
})

/** GET /admin/api/accounts?query&page: the accounts, searchable by email. */
adminApp.get('/admin/api/accounts', async (c) => {
  const { bucket, settings } = storage(c)
  const page = Math.max(1, Number.parseInt(c.req.query('page') ?? '1', 10) || 1)
  return c.json(
    await listAdminAccounts(bucket, settings, c.req.query('query') ?? '', page)
  )
})

/** GET /admin/api/accounts/:accountId: usage vs quota and every backup. */
adminApp.get('/admin/api/accounts/:accountId', async (c) => {
  const { accountId, bucket, settings } = await requireAccount(c)
  const { record } = await readAccount(bucket, accountId)
  return c.json({
    ...describeAccount(accountId, record, settings.limits),
    backups: [...record.backups]
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(publicBackup),
  })
})

/** PUT …/quota { quotaBytes }: 0-50 GiB, or null for the default. */
adminApp.put('/admin/api/accounts/:accountId/quota', async (c) => {
  const { quotaBytes } = (await readJsonBody(c)) as { quotaBytes?: unknown }
  if (
    quotaBytes !== null &&
    !(Number.isSafeInteger(quotaBytes) && (quotaBytes as number) >= 0 && (quotaBytes as number) <= MAX_ADMIN_QUOTA_BYTES)
  ) {
    throw new SyncError(400, 'invalid_request', 'quotaBytes must be 0-50 GiB, or null')
  }
  return changeAccount(c, 'quotaBytes', quotaBytes as number | null)
})

/** PUT …/suspended { suspended }: pause or resume new uploads. */
adminApp.put('/admin/api/accounts/:accountId/suspended', async (c) => {
  const { suspended } = (await readJsonBody(c)) as { suspended?: unknown }
  if (typeof suspended !== 'boolean') {
    throw new SyncError(400, 'invalid_request', 'suspended must be a boolean')
  }
  return changeAccount(c, 'suspended', suspended)
})

/** POST …/reconcile: recompute the usage from the bucket now. */
adminApp.post('/admin/api/accounts/:accountId/reconcile', async (c) => {
  const { accountId, bucket } = await requireAccount(c)
  const result = await reconcileAccount(
    bucket,
    accountId,
    storage(c).settings.limits.retentionDays
  )
  c.set('audit', {
    before: { usedBytes: result.usedBytesBefore },
    after: { usedBytes: result.usedBytesAfter },
  })
  return c.json(result)
})

/** DELETE …/:accountId { confirm }: everything the account has; confirm = its email or id. */
adminApp.delete('/admin/api/accounts/:accountId', async (c) => {
  const { confirm } = (await readJsonBody(c)) as { confirm?: unknown }
  const { accountId, bucket } = await requireAccount(c)
  const { record } = await readAccount(bucket, accountId)
  if (typeof confirm !== 'string' || (confirm !== accountId && confirm !== record.email)) {
    throw new SyncError(400, 'confirmation_required', 'Type the account’s email to confirm')
  }
  const { deletedBackups } = await deleteAccount(bucket, accountId)
  c.set('audit', {
    before: { email: record.email, backups: record.backups.length, usedBytes: record.usedBytes },
    after: { deleted: true },
  })
  return c.json({ deletedBackups })
})

/** GET /admin/api/tombstones: what deleted accounts keep (limits only), until purged. */
adminApp.get('/admin/api/tombstones', async (c) => {
  const { bucket } = storage(c)
  const ids = (await bucket.list(TOMBSTONES_PREFIX)).map(({ key }) =>
    key.slice(TOMBSTONES_PREFIX.length, -'.json'.length)
  )
  const tombstones = await Promise.all(
    ids.filter((id) => ACCOUNT_ID.test(id)).map(async (accountId) => {
      const tombstone = await readTombstone(bucket, accountId)
      return tombstone && {
        accountId,
        ...tombstone,
        purgeAt: tombstone.deletedAt + TOMBSTONE_DAYS * 24 * 60 * 60 * 1000,
      }
    })
  )
  return c.json({ tombstones: tombstones.filter(Boolean) })
})

/** DELETE /admin/api/tombstones/:accountId: purge a deleted account's limits now. */
adminApp.delete('/admin/api/tombstones/:accountId', async (c) => {
  const accountId = c.req.param('accountId')
  if (!ACCOUNT_ID.test(accountId)) {
    throw new SyncError(400, 'invalid_request', 'Invalid account id')
  }
  const { bucket } = storage(c)
  const tombstone = await readTombstone(bucket, accountId)
  if (!tombstone) throw new SyncError(404, 'not_found', 'No such tombstone')
  await bucket.delete(tombstoneKey(accountId))
  c.set('audit', { before: tombstone, after: { purged: true } })
  return c.json({ purged: true })
})

/** GET /admin/api/audit?limit: the newest audit entries. */
adminApp.get('/admin/api/audit', async (c) => {
  const { bucket } = storage(c)
  const limit = Math.min(500, Math.max(1, Number(c.req.query('limit') ?? 100) || 100))
  return c.json({ entries: await readAudit(bucket, limit) })
})

adminApp.route('/admin/api/library', adminLibrary)
adminApp.route('/admin/api/directory', adminDirectory)
adminApp.route('/admin/api/churches', adminChurches)
adminApp.route('/admin/api/feedback', adminFeedback)

adminApp.notFound((c) => c.json({ error: 'Not found' }, 404))

export default adminApp
