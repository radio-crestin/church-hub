import type { GenericEndpointContext, Session } from 'better-auth'
import { rememberAccount } from '../sync/account/accountRecord'
import { sessionGenerationAtSignIn } from '../sync/members/webSessionGeneration'
import { appleSubject, emailSubject } from '../sync/owner/accountSubject'
import type { SyncStore } from '../sync/state/ChurchState'
import { isWebSignInPage } from '../sync/owner/isWebSignInPage'
import type { AccountProvider } from './Accounts'
import { usedLogin } from './justUsedLogin'
import { sessionFlow } from './sessionFlow'
import { signInProviderOf } from './signInProviderOf'

/** What a session carries besides better-auth's own fields (AccountSession). */
export interface SessionStamp {
  provider: AccountProvider
  subject: string
  generation: number
  /**
   * Made for a sign-in that answers the church PC (or any page but the web
   * app's sign-in page): it ends at the finish and never renews a ticket,
   * so a shared church computer's browser isn't left signed in.
   */
  pcFlow: boolean
}

/**
 * The provider's id of the login the person just signed in with: the one
 * this callback wrote (usedLogin), never another login of the same email.
 */
function loginSubject(ctx: GenericEndpointContext, provider: AccountProvider, email: string) {
  if (provider === 'email') return { subject: emailSubject(email) }
  const login = usedLogin(ctx)
  if (login?.providerId !== provider) throw new Error(`[accounts] no ${provider} login for the new session`)
  if (provider === 'google') return { subject: login.accountId }
  return { subject: appleSubject(login.accountId), refreshToken: login.refreshToken ?? undefined }
}

/**
 * Stamps a new session (better-auth's session.create.before) with who
 * signed the person in, the login's subject, the account's session
 * generation, so a sign-out or deletion ends it (readSignedIn), and
 * whether it was made for the PC (pcFlow): only an admin panel sign-in or
 * a flow back to the web app's sign-in page keeps a browser session. An Apple
 * login's email and refresh token are kept for Apple's notifications and
 * the revoke a deletion owes (accountRecord).
 */
export async function stampSession(
  store: SyncStore,
  session: Session,
  ctx: GenericEndpointContext | null
): Promise<SessionStamp> {
  const provider = signInProviderOf(ctx)
  const user = await ctx?.context.internalAdapter.findUserById(session.userId)
  if (!ctx || !user) throw new Error('[accounts] a session for no user')
  const email = user.email.toLowerCase()
  const { subject, refreshToken } = loginSubject(ctx, provider, email)
  if (provider === 'apple') {
    await rememberAccount(store, { subject, email, refreshToken }).catch((error: unknown) =>
      console.error('[accounts] Apple login record not kept:', error)
    )
  }
  const flow = await sessionFlow(ctx, store)
  // An email code is always asked on a flow's page; a provider's callback outside one is the admin panel's.
  const pcFlow = flow ? !isWebSignInPage(flow.returnUrl) : provider === 'email'
  return { provider, subject, generation: await sessionGenerationAtSignIn(store, email), pcFlow }
}
