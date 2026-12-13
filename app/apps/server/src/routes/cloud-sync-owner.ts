import { syncServiceFailure } from './syncServiceFailure'
import type { RequestContext } from '../middleware/types'
import {
  acceptCloudChurch,
  completeOwnerSignIn,
  keepCloudChurch,
  listAccountChurches,
  listOwnerChurches,
  type OwnerSignInIntent,
  ownerSignInProviders,
  recoverCloudChurch,
  resetCloudChurch,
  type SignInProvider,
  setOwnerSession,
  startOwnerSignIn,
  transferCloudChurch,
} from '../service/sync'
import { parseChurchProfileInput } from '../service/sync/cloud/church-profile/parseChurchProfileInput'
import { saveChurchProfile } from '../service/sync/cloud/church-profile/saveChurchProfile'
import { SlugTakenError } from '../service/sync/cloud/church-profile/types'
import { isCloudOwnerCaller } from '../service/sync/cloud/isCloudOwnerCaller'
import {
  isOwnerSessionCaller,
  requireOwnerSession,
} from '../service/sync/cloud/ownerSession'
import { escapeHtml } from '../service/text-search/text/escapeHtml'
import { createLogger } from '../utils/logger'
import { toErrorMessage } from '../utils/toErrorMessage'

const logger = createLogger('sync')

const INTENTS: OwnerSignInIntent[] = ['connect', 'claim', 'manage']
const PROVIDERS: SignInProvider[] = ['google', 'apple', 'email']
const CHURCH_PATH =
  /^\/api\/sync\/cloud\/owner\/churches\/([A-Za-z0-9_-]{1,64})\/(recover|transfer|accept)$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Errors the user acts on (sign in again, pick a PC…), with their status. */
const STATUS_BY_ERROR: Record<string, number> = {
  already_connected: 409,
  not_connected: 409,
  server_in_use: 409,
  owner_only: 403,
}

/**
 * The answer to a failed owner action: a slug another church has (with a
 * free one to suggest), else as any action through the sync service
 * (syncServiceFailure: codes only, the user's own errors as mapped).
 */
function failure(error: unknown): Response {
  if (error instanceof SlugTakenError) {
    return Response.json(
      { error: error.message, suggestion: error.suggestion },
      { status: 409 },
    )
  }
  return syncServiceFailure(error, STATUS_BY_ERROR, logger)
}

async function answer(work: () => Promise<unknown>): Promise<Response> {
  try {
    return Response.json({ data: await work() })
  } catch (error) {
    return failure(error)
  }
}

/** Owner routes open to anyone allowed here: signing in or out (and with whom), and the sign-in's return. */
const SESSION_PATHS = new Set([
  '/api/sync/cloud/owner/providers',
  '/api/sync/cloud/owner/sign-in',
  '/api/sync/cloud/owner/callback',
  '/api/sync/cloud/owner/sign-out',
])

/** Whether a route acts with the owner's Google session (its ticket). */
const actsAsOwner = (pathname: string) =>
  pathname === '/api/sync/cloud/profile' ||
  (pathname.startsWith('/api/sync/cloud/owner/') &&
    !SESSION_PATHS.has(pathname))

/** The page the browser lands on after the sign-in, in both app languages. */
function callbackPage(english: string, romanian: string): Response {
  return new Response(
    `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Church Hub</title></head><body style="font-family:system-ui;padding:2rem;text-align:center"><p>${escapeHtml(english)}</p><p>${escapeHtml(romanian)}</p><script>setTimeout(()=>window.close(),1500)</script></body></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )
}

/**
 * The church's owner on this PC (T-172), localhost only. Its sign-in is the
 * Church Hub Cloud sign-in: a super admin's also signs in to cloud backup.
 * Every route but the sign-in's own acts with the owner's session, for
 * whoever signed in for it here only (403 owner_only for anyone else, and
 * for everyone while no owner is signed in).
 * GET  /api/sync/cloud/owner/providers            → who the sync service signs owners in with
 * POST /api/sync/cloud/owner/sign-in              { intent, provider?, serviceUrl?, profile? } → { authUrl }
 * PUT  /api/sync/cloud/profile                    { name, city, country, slug? } → the church's profile
 * GET  /api/sync/cloud/owner/callback             the sign-in's return (HTML)
 * POST /api/sync/cloud/owner/sign-out
 * GET  /api/sync/cloud/owner/churches             the owner's church servers
 * GET  /api/sync/cloud/owner/account-churches     the churches the owner's account opens on the web (the owner only)
 * POST /api/sync/cloud/owner/churches/:id/recover this PC becomes its server
 * POST /api/sync/cloud/owner/churches/:id/transfer { email }
 * POST /api/sync/cloud/owner/churches/:id/accept
 * POST /api/sync/cloud/owner/reset                revoke every device, new path
 * POST /api/sync/cloud/keep                       { here } after server_in_use
 */
export async function handleCloudSyncOwnerRoutes(
  req: Request,
  url: URL,
  {
    isAdmin,
    context = null,
  }: { isAdmin: boolean; context?: RequestContext | null },
): Promise<Response | null> {
  const { pathname } = url
  const post = req.method === 'POST'

  // What acts with the owner's Google session is for whoever signed in for
  // it here, and nothing without one; each service checks again where it
  // reads the ticket (requireOwnerSession), the session then as it is.
  if (actsAsOwner(pathname) && !isOwnerSessionCaller(context)) {
    return Response.json({ error: 'owner_only' }, { status: 403 })
  }

  if (pathname === '/api/sync/cloud/owner/providers' && req.method === 'GET') {
    return answer(async () => ({ providers: await ownerSignInProviders() }))
  }

  if (pathname === '/api/sync/cloud/owner/sign-in' && post) {
    const body = (await req.json().catch(() => ({}))) as {
      intent?: unknown
      provider?: unknown
      serviceUrl?: unknown
      profile?: unknown
    }
    const intent = body.intent as OwnerSignInIntent
    if (!INTENTS.includes(intent)) {
      return Response.json({ error: 'intent is required' }, { status: 400 })
    }
    const provider = (body.provider ?? 'google') as SignInProvider
    if (!PROVIDERS.includes(provider)) {
      return Response.json(
        { error: 'provider must be google or apple' },
        { status: 400 },
      )
    }
    const serviceUrl =
      typeof body.serviceUrl === 'string' && body.serviceUrl
        ? body.serviceUrl
        : undefined
    const profile = parseChurchProfileInput(body.profile)
    if (body.profile !== undefined && !profile) {
      return Response.json(
        { error: 'profile needs a name, a city and a country' },
        { status: 400 },
      )
    }
    return answer(() =>
      startOwnerSignIn(intent, serviceUrl, {
        linkCloudBackup: isAdmin,
        profile,
        startedBy: context?.userId ?? null,
        provider,
      }),
    )
  }

  if (pathname === '/api/sync/cloud/profile' && req.method === 'PUT') {
    const profile = parseChurchProfileInput(await req.json().catch(() => null))
    if (!profile) {
      return Response.json(
        { error: 'name, city and country are required' },
        { status: 400 },
      )
    }
    return answer(() =>
      saveChurchProfile(profile, requireOwnerSession(context).ticket),
    )
  }

  if (pathname === '/api/sync/cloud/owner/callback' && req.method === 'GET') {
    try {
      const { email } = await completeOwnerSignIn({
        nonce: url.searchParams.get('nonce'),
        ticket: url.searchParams.get('ticket'),
        expiresAt: url.searchParams.get('expiresAt'),
        grant: url.searchParams.get('grant'),
        error: url.searchParams.get('error'),
      })
      return callbackPage(
        `Signed in to Church Hub Cloud as ${email}. You can close this window and return to Church Hub.`,
        `Te-ai conectat la Church Hub Cloud ca ${email}. Poți închide fereastra și reveni în Church Hub.`,
      )
    } catch (error) {
      const message = toErrorMessage(error)
      logger.warning(`Owner sign-in refused: ${message}`)
      return callbackPage(
        `Sign-in failed: ${message}`,
        `Conectarea nu a reușit: ${message}`,
      )
    }
  }

  if (pathname === '/api/sync/cloud/owner/sign-out' && post) {
    setOwnerSession(null)
    return Response.json({ data: { signedOut: true } })
  }

  if (pathname === '/api/sync/cloud/owner/churches' && req.method === 'GET') {
    return answer(() => listOwnerChurches(context))
  }

  if (
    pathname === '/api/sync/cloud/owner/account-churches' &&
    req.method === 'GET'
  ) {
    // The owner's own churches: for the owner only, not whoever manages users.
    if (!(await isCloudOwnerCaller(context))) {
      return Response.json({ error: 'owner_only' }, { status: 403 })
    }
    return answer(() => listAccountChurches(context))
  }

  if (pathname === '/api/sync/cloud/owner/reset' && post) {
    return answer(() => resetCloudChurch(context))
  }

  const church = pathname.match(CHURCH_PATH)
  if (church && post) {
    const [, churchId, action] = church as [string, string, string]
    if (action === 'recover') {
      return answer(() => recoverCloudChurch(context, churchId))
    }
    if (action === 'accept') {
      return answer(() => acceptCloudChurch(context, churchId))
    }
    const body = (await req.json().catch(() => ({}))) as { email?: unknown }
    const email =
      typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (!EMAIL.test(email)) {
      return Response.json({ error: 'invalid_email' }, { status: 400 })
    }
    return answer(() => transferCloudChurch(context, churchId, email))
  }

  if (pathname === '/api/sync/cloud/keep' && post) {
    const body = (await req.json().catch(() => ({}))) as { here?: unknown }
    if (typeof body.here !== 'boolean') {
      return Response.json({ error: 'here must be a boolean' }, { status: 400 })
    }
    const here = body.here
    return answer(async () => {
      await keepCloudChurch(here)
      return { kept: here }
    })
  }

  return null
}
