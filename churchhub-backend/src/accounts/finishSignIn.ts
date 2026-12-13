import { answerSignIn } from '../sync/owner/answerSignIn'
import { failedSignIn } from '../sync/owner/signInAnswer'
import { createSyncStore } from '../sync/state/createSyncStore'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { appleRevoker } from './appleRevoker'
import { readSignedIn } from './readSignedIn'
import { isExpired, openSignInFlow } from './signInFlow'
import { signInErrorCode } from './signInErrorCode'

/** Where the browser goes on, and whether the sign-in it made ends here. */
export interface FinishedSignIn {
  url: string
  /**
   * A deletion's confirming sign-in never stays: deleted, the account's
   * sessions ended anyway; another account, this browser isn't left
   * signed in as someone it didn't mean to be.
   */
  endSession: boolean
}

/**
 * Finishes a sign-in where better-auth comes back: the client's page with
 * its tickets (answerSignIn), the deletion the sign-in confirms, or why it
 * failed. Only a session made after the flow started counts, so an older
 * session in this browser never answers for a new sign-in.
 */
export async function finishSignIn(
  env: Bindings,
  request: Request,
  query: { flow?: string; error?: string }
): Promise<FinishedSignIn> {
  const store = createSyncStore(env)
  const flow = query.flow ? await openSignInFlow(query.flow, store.secret) : null
  if (!flow) throw new SyncError(400, 'invalid_request', 'Invalid or expired sign-in')
  const failed = (code: string) => ({ url: failedSignIn(flow, code), endSession: false })
  if (query.error) return failed(signInErrorCode(query.error))
  if (isExpired(flow)) return failed('expired')
  const session = await readSignedIn(env, request)
  if (!session || session.createdAt < flow.createdAt) return failed('not_signed_in')
  const account = { subject: session.subject, email: session.email, provider: session.provider }
  const revoke = flow.deleteSubject ? await appleRevoker(env, store, session) : undefined
  return {
    url: await answerSignIn(env, flow, account, store.secret, revoke),
    endSession: Boolean(flow.deleteSubject),
  }
}
