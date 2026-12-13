import type { Bindings } from '../../types'
import { SyncError } from '../SyncError'
import { appleSubject } from '../owner/accountSubject'
import { SIGN_IN_MAX_AGE_MS } from '../owner/ownerSignIn'
import { openOAuthState } from '../owner/sealOAuthState'
import { answerSignIn } from '../owner/answerSignIn'
import { failedSignIn } from '../owner/signInAnswer'
import { rememberAccount } from '../account/accountRecord'
import { createSyncStore } from '../state/createSyncStore'
import { appleSettings } from './appleSettings'
import { exchangeAppleCode } from './exchangeAppleCode'
import { revokeAppleGrant } from './revokeAppleGrant'
import { verifyAppleIdToken } from './verifyAppleIdToken'

/** What Apple posts to the callback. */
export interface AppleCallback {
  code?: string
  state?: string
  error?: string
}

/** Apple's cancel, named as Google's, so clients treat both alike. */
const errorCode = (error: string) =>
  error === 'user_cancelled_authorize' ? 'access_denied' : 'apple_error'

/**
 * Finishes a Sign in with Apple: swaps Apple's code for its tokens
 * (server to server), verifies the identity token (Apple's signature, this
 * Services ID, the sealed nonce, a verified email) and answers like a
 * Google sign-in (answerSignIn), for the account `apple:<sub>`. Apple's
 * tokens are dropped, used only to revoke the grant when the sign-in
 * confirms a deletion; a sign-in keeps the account's email (accountRecord),
 * for Apple's notifications.
 */
export async function finishAppleSignIn(
  env: Bindings,
  baseUrl: string,
  form: AppleCallback
): Promise<string> {
  const settings = appleSettings(env, baseUrl)
  const state = form.state ? await openOAuthState(form.state, settings.secret) : null
  if (!state?.appleNonce || state.provider !== 'apple') {
    throw new SyncError(400, 'invalid_request', 'Invalid or expired sign-in')
  }
  if (form.error) return failedSignIn(state, errorCode(form.error))
  if (!form.code) return failedSignIn(state, 'missing_code')
  if (Date.now() - state.createdAt > SIGN_IN_MAX_AGE_MS) return failedSignIn(state, 'expired')

  const tokens = await exchangeAppleCode(
    settings,
    form.code,
    settings.servicesId,
    settings.redirectUri
  )
  if (!tokens) return failedSignIn(state, 'token_exchange_failed')
  const account = await verifyAppleIdToken(tokens.id_token, {
    keysUrl: settings.keysUrl,
    clientId: settings.servicesId,
    nonce: state.appleNonce,
  })
  if (!account) return failedSignIn(state, 'unverified_account')
  const identity = { subject: appleSubject(account.sub), email: account.email }
  if (!state.deleteSubject) {
    await rememberAccount(createSyncStore(env), identity).catch((error: unknown) =>
      console.error('[sync] Apple sign-in: account record not kept:', error)
    )
  }
  return answerSignIn(env, state, identity, settings.secret, () =>
    revokeAppleGrant(settings, tokens, settings.servicesId)
  )
}
