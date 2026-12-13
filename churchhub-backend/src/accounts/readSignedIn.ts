import { currentSessionGeneration } from '../sync/members/webSessionGeneration'
import { createSyncStore } from '../sync/state/createSyncStore'
import type { Bindings } from '../types'
import type { AccountSession } from './Accounts'
import type { Accounts } from './Accounts'
import { accountsOf } from './accountsOf'

/**
 * The request's signed-in account: its session, while the account hasn't
 * signed out everywhere or been deleted since (its generation moved on).
 * Every route that takes a session reads it here, never from better-auth
 * alone, since a stateless session can't be deleted.
 */
export async function readSignedIn(
  env: Bindings,
  request: Request,
  accounts: Accounts = accountsOf(env, request.url)
): Promise<AccountSession | null> {
  const session = await accounts.readSession(request)
  if (!session) return null
  const generation = await currentSessionGeneration(createSyncStore(env), session.email)
  return session.generation === generation ? session : null
}
