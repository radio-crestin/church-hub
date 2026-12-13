import type { GenericEndpointContext, Session } from 'better-auth'
import { rememberAccount } from '../sync/account/accountRecord'
import { sessionGenerationAtSignIn } from '../sync/members/webSessionGeneration'
import { appleSubject, emailSubject } from '../sync/owner/accountSubject'
import type { SyncStore } from '../sync/state/ChurchState'
import type { AccountProvider } from './Accounts'
import { signInProviderOf } from './signInProviderOf'

/** What a session carries besides better-auth's own fields (AccountSession). */
export interface SessionStamp {
  provider: AccountProvider
  subject: string
  generation: number
}

/** The provider's id of the login the person just signed in with. */
async function loginSubject(
  ctx: GenericEndpointContext,
  userId: string,
  provider: AccountProvider,
  email: string
) {
  if (provider === 'email') return { subject: emailSubject(email) }
  const accounts = await ctx.context.internalAdapter.findAccounts(userId)
  const login = accounts.find((account) => account.providerId === provider)
  if (!login) throw new Error(`[accounts] no ${provider} login for the new session`)
  if (provider === 'google') return { subject: login.accountId }
  return { subject: appleSubject(login.accountId), refreshToken: login.refreshToken ?? undefined }
}

/**
 * Stamps a new session (better-auth's session.create.before) with who
 * signed the person in, the login's subject and the account's session
 * generation, so a sign-out or deletion ends it (readSignedIn). An Apple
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
  const { subject, refreshToken } = await loginSubject(ctx, session.userId, provider, email)
  if (provider === 'apple') {
    await rememberAccount(store, { subject, email, refreshToken }).catch((error: unknown) =>
      console.error('[accounts] Apple login record not kept:', error)
    )
  }
  return { provider, subject, generation: await sessionGenerationAtSignIn(store, email) }
}
