import { grantForOwnerSignIn } from '../../backup/auth/grantForOwnerSignIn'
import type { Bindings } from '../../types'
import { buildAuthUrl, exchangeCodeForTokens } from '../../utils/oauth'
import { generateCodeChallenge, generateCodeVerifier } from '../../utils/pkce'
import { SyncError } from '../SyncError'
import { adminTicketFor } from './adminTicket'
import { isAllowedReturnUrl, isLoopback } from './isAllowedReturnUrl'
import { createOwnerTicket } from './ownerTicket'
import { openOAuthState, sealOAuthState } from './sealOAuthState'

/** A sign-in left unfinished this long is refused. */
const SIGN_IN_MAX_AGE_MS = 10 * 60 * 1000
const SCOPE = 'openid email'
/** base64url SHA-256: 43 characters. */
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/

function settings(env: Bindings, baseUrl: string) {
  if (!env.SYNC_SECRET || !env.YOUTUBE_CLIENT_ID) {
    throw new SyncError(503, 'not_configured', 'Google sign-in is not configured')
  }
  return {
    secret: env.SYNC_SECRET,
    clientId: env.YOUTUBE_CLIENT_ID,
    redirectUri:
      env.OWNER_REDIRECT_URI ||
      `${baseUrl}/sync/owner/callback`,
  }
}

/**
 * Starts the owner's Google sign-in: the PC's return address and nonce are
 * sealed into the OAuth state with the PKCE verifier, and the browser goes
 * to Google's account chooser. A PC that also wants cloud backup sends the
 * hash of its backup verifier (`backupChallenge`); released apps send none.
 */
export async function startOwnerSignIn(
  env: Bindings,
  baseUrl: string,
  returnUrl: string | undefined,
  nonce: string | undefined,
  backupChallenge?: string
): Promise<string> {
  const { secret, clientId, redirectUri } = settings(env, baseUrl)
  if (!returnUrl || !isAllowedReturnUrl(returnUrl, env.ALLOWED_ORIGINS)) {
    throw new SyncError(400, 'invalid_request', 'returnUrl is not allowed')
  }
  if (!nonce || !/^[A-Za-z0-9_-]{16,128}$/.test(nonce)) {
    throw new SyncError(400, 'invalid_request', 'nonce is required')
  }
  if (backupChallenge !== undefined && !CHALLENGE.test(backupChallenge)) {
    throw new SyncError(400, 'invalid_request', 'backupChallenge is invalid')
  }
  const codeVerifier = generateCodeVerifier()
  const url = new URL(
    buildAuthUrl({
      clientId,
      redirectUri,
      codeChallenge: await generateCodeChallenge(codeVerifier),
      scope: SCOPE,
      prompt: 'select_account',
      offline: false,
      endpoint: env.GOOGLE_AUTH_URL,
    })
  )
  url.searchParams.set(
    'state',
    await sealOAuthState(
      {
        codeVerifier,
        returnUrl,
        nonce,
        ...(backupChallenge && { backupChallenge }),
        createdAt: Date.now(),
      },
      secret
    )
  )
  return url.toString()
}

/**
 * Finishes the sign-in: exchanges Google's code, reads the account's
 * verified id and email, and returns the PC's callback URL carrying a
 * signed owner ticket and the PC's nonce (or the error). When the PC sent
 * a backup challenge and this backend runs cloud backup, a backup `grant`
 * for the same account rides along, usable only with the PC's verifier.
 */
export async function finishOwnerSignIn(
  env: Bindings,
  baseUrl: string,
  query: { code?: string; state?: string; error?: string }
): Promise<string> {
  const { secret, clientId, redirectUri } = settings(env, baseUrl)
  const state = query.state ? await openOAuthState(query.state, secret) : null
  if (!state) {
    throw new SyncError(400, 'invalid_request', 'Invalid or expired sign-in')
  }
  // The PC's loopback page reads the answer from the query; a web page gets
  // it in the fragment, which never reaches its server's logs.
  const params = new URLSearchParams({ nonce: state.nonce })
  const answer = () => {
    const back = new URL(state.returnUrl)
    if (isLoopback(back)) {
      for (const [key, value] of params) back.searchParams.set(key, value)
    } else {
      back.hash = params.toString()
    }
    return back.toString()
  }
  const fail = (error: string) => {
    params.set('error', error)
    return answer()
  }
  if (query.error) return fail(query.error)
  if (!query.code) return fail('missing_code')
  if (Date.now() - state.createdAt > SIGN_IN_MAX_AGE_MS) return fail('expired')

  const tokens = await exchangeCodeForTokens({
    code: query.code,
    clientId,
    clientSecret: env.YOUTUBE_CLIENT_SECRET,
    redirectUri,
    codeVerifier: state.codeVerifier,
    endpoint: env.GOOGLE_TOKEN_URL,
  }).catch((error: unknown) => {
    console.error('[sync] owner sign-in: token exchange failed:', error)
    return null
  })
  if (!tokens) return fail('token_exchange_failed')
  const response = await fetch(
    env.GOOGLE_USERINFO_URL || 'https://openidconnect.googleapis.com/v1/userinfo',
    { headers: { Authorization: `Bearer ${tokens.access_token}` } }
  )
  const user = response.ok
    ? ((await response.json()) as {
        sub?: string
        email?: string
        email_verified?: boolean
      })
    : null
  if (!user?.sub || !user.email || user.email_verified !== true) {
    return fail('unverified_account')
  }

  const email = user.email.toLowerCase()
  const { ticket, expiresAt } = await createOwnerTicket(
    { googleSub: user.sub, email },
    secret
  )
  params.set('ticket', ticket)
  params.set('expiresAt', String(expiresAt))
  const adminTicket = await adminTicketFor(
    env,
    { googleSub: user.sub, email },
    new URL(state.returnUrl),
    secret
  )
  if (adminTicket) params.set('adminTicket', adminTicket)
  const grant = state.backupChallenge
    ? await grantForOwnerSignIn(
        env,
        { sub: user.sub, email },
        state.backupChallenge
      )
    : null
  if (grant) params.set('grant', grant)
  return answer()
}
