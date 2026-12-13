import { grantForOwnerSignIn } from '../../backup/auth/grantForOwnerSignIn'
import type { Bindings } from '../../types'
import { adminTicketFor } from './adminTicket'
import { isLoopback } from './isAllowedReturnUrl'
import type { SignedInAccount } from './OwnerIdentity'
import { createOwnerTicket } from './ownerTicket'
import type { SignInFlow } from '../../accounts/signInFlow'

/**
 * The sign-in's return address carrying `params`: in the query for the
 * PC's loopback page, in the fragment for a web page, which never reaches
 * its server's logs.
 */
export function answerUrl(returnUrl: string, params: URLSearchParams): string {
  const back = new URL(returnUrl)
  if (isLoopback(back)) {
    for (const [key, value] of params) back.searchParams.set(key, value)
  } else {
    back.hash = params.toString()
  }
  return back.toString()
}

/** The return address with the sign-in's nonce and why it failed. */
export const failedSignIn = (state: SignInFlow, error: string): string =>
  answerUrl(state.returnUrl, new URLSearchParams({ nonce: state.nonce, error }))

/**
 * The return address for an account that has just signed in: its
 * owner ticket, a super admin's ticket beside it (adminTicketFor), and a
 * cloud backup grant when the PC sent a backup challenge, this backend
 * runs cloud backup and Google signed the account in: cloud backups stay
 * Google accounts, so after Apple or a code the PC turns them on with its
 * own Google sign-in.
 */
export async function signedInAnswer(
  env: Bindings,
  state: SignInFlow,
  account: SignedInAccount,
  secret: string
): Promise<string> {
  const params = new URLSearchParams({ nonce: state.nonce })
  const { ticket, expiresAt } = await createOwnerTicket(account, secret)
  params.set('ticket', ticket)
  params.set('expiresAt', String(expiresAt))
  const adminTicket = await adminTicketFor(env, account, new URL(state.returnUrl), secret)
  if (adminTicket) params.set('adminTicket', adminTicket)
  const grant =
    state.backupChallenge && account.provider === 'google'
      ? await grantForOwnerSignIn(env, { sub: account.subject, email: account.email }, state.backupChallenge)
      : null
  if (grant) params.set('grant', grant)
  return answerUrl(state.returnUrl, params)
}
