import type { Bindings } from '../types'
import type { Accounts, AccountSession } from './Accounts'
import { accountsOf } from './accountsOf'
import { isSuperAdminSession } from './isSuperAdminSession'
import { readSignedIn } from './readSignedIn'
import { sessionEndsAt } from './sessionEndsAt'

/** A session that hasn't ended, and what it is. */
export interface LiveSession {
  session: AccountSession
  superAdmin: boolean
  /** Unix seconds. */
  endsAt: number
}

/**
 * The request's session while it lasts (sessionEndsAt) and its account
 * hasn't signed out everywhere since (readSignedIn); else null, and null
 * too for one made for the church PC's sign-in (pcFlow), which no page of
 * that browser may renew into tickets or the admin panel.
 */
export async function readLiveSession(
  env: Bindings,
  request: Request,
  accounts: Accounts = accountsOf(env, request.url)
): Promise<LiveSession | null> {
  const session = await readSignedIn(env, request, accounts)
  if (!session || session.pcFlow) return null
  const superAdmin = isSuperAdminSession(env, session)
  const endsAt = sessionEndsAt(session, superAdmin)
  return endsAt > Date.now() / 1000 ? { session, superAdmin, endsAt } : null
}
