import type { Bindings } from '../../types'
import { buildAuthUrl, exchangeCodeForTokens } from '../../utils/oauth'
import { generateCodeChallenge, generateCodeVerifier } from '../../utils/pkce'
import { appleAuthUrl } from '../apple/appleAuthUrl'
import { appleSettings } from '../apple/appleSettings'
import { SyncError } from '../SyncError'
import { providerOf, type SignInProvider } from './accountSubject'
import { isAllowedReturnUrl } from './isAllowedReturnUrl'
import { openOAuthState, type OwnerOAuthState, sealOAuthState } from './sealOAuthState'
import { answerSignIn } from './answerSignIn'
import { failedSignIn } from './signInAnswer'

/** A sign-in left unfinished this long is refused. */
export const SIGN_IN_MAX_AGE_MS = 10 * 60 * 1000
const SCOPE = 'openid email'
/** base64url SHA-256: 43 characters. */
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/

/** What a client asks a sign-in for. */
export interface SignInRequest {
  provider: string | undefined
  returnUrl: string | undefined
  nonce: string | undefined
  backupChallenge?: string
  /** A deletion confirmed by signing this account in again (startAccountDeletion); never from a query. */
  deleteSubject?: string
}

function googleSettings(env: Bindings, baseUrl: string) {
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

/** The provider asked for: Google when none is named (released apps name none). */
function readProvider({ provider, deleteSubject }: SignInRequest): SignInProvider {
  if (deleteSubject) return providerOf(deleteSubject)
  if (provider === undefined || provider === 'google') return 'google'
  if (provider === 'apple') return 'apple'
  throw new SyncError(400, 'invalid_request', 'provider is not supported')
}

/** What the sign-in keeps sealed whichever provider it goes through, checked. */
function checkedStart(env: Bindings, request: SignInRequest): Omit<OwnerOAuthState, 'provider'> {
  const { returnUrl, nonce, backupChallenge, deleteSubject } = request
  if (!returnUrl || !isAllowedReturnUrl(returnUrl, env.ALLOWED_ORIGINS)) {
    throw new SyncError(400, 'invalid_request', 'returnUrl is not allowed')
  }
  if (!nonce || !/^[A-Za-z0-9_-]{16,128}$/.test(nonce)) {
    throw new SyncError(400, 'invalid_request', 'nonce is required')
  }
  if (backupChallenge !== undefined && !CHALLENGE.test(backupChallenge)) {
    throw new SyncError(400, 'invalid_request', 'backupChallenge is invalid')
  }
  return {
    returnUrl,
    nonce,
    ...(backupChallenge && { backupChallenge }),
    ...(deleteSubject && { deleteSubject }),
    createdAt: Date.now(),
  }
}

/**
 * Starts a sign-in with Google (its account chooser) or Apple: the
 * client's return address and nonce are sealed into the OAuth state, with
 * Google's PKCE verifier or the nonce Apple's identity token must carry.
 * A PC that also wants cloud backup sends the hash of its backup verifier
 * (`backupChallenge`); released apps send neither it nor a provider.
 */
export async function startOwnerSignIn(
  env: Bindings,
  baseUrl: string,
  request: SignInRequest
): Promise<string> {
  const provider = readProvider(request)
  if (provider === 'apple') {
    const settings = appleSettings(env, baseUrl)
    const appleNonce = generateCodeVerifier()
    const state = { ...checkedStart(env, request), provider, appleNonce }
    return appleAuthUrl(settings, await sealOAuthState(state, settings.secret), appleNonce)
  }
  const { secret, clientId, redirectUri } = googleSettings(env, baseUrl)
  const start = checkedStart(env, request)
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
  url.searchParams.set('state', await sealOAuthState({ ...start, codeVerifier }, secret))
  return url.toString()
}

/**
 * Finishes a Google sign-in: exchanges Google's code, reads the account's
 * verified id and email, and returns the client's address carrying a
 * signed owner ticket and its nonce (answerSignIn: or the deletion it
 * confirms), or the error.
 */
export async function finishOwnerSignIn(
  env: Bindings,
  baseUrl: string,
  query: { code?: string; state?: string; error?: string }
): Promise<string> {
  const { secret, clientId, redirectUri } = googleSettings(env, baseUrl)
  const state = query.state ? await openOAuthState(query.state, secret) : null
  if (!state?.codeVerifier || (state.provider ?? 'google') !== 'google') {
    throw new SyncError(400, 'invalid_request', 'Invalid or expired sign-in')
  }
  if (query.error) return failedSignIn(state, query.error)
  if (!query.code) return failedSignIn(state, 'missing_code')
  if (Date.now() - state.createdAt > SIGN_IN_MAX_AGE_MS) return failedSignIn(state, 'expired')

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
  if (!tokens) return failedSignIn(state, 'token_exchange_failed')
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
    return failedSignIn(state, 'unverified_account')
  }
  return answerSignIn(env, state, { subject: user.sub, email: user.email.toLowerCase() }, secret)
}
