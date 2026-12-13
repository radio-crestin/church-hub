import { checkedSignIn } from '../../accounts/checkedSignIn'
import { sealSignInFlow } from '../../accounts/signInFlow'
import { signInStartUrl } from '../../accounts/startSignIn'
import type { Bindings } from '../../types'
import type { OwnerIdentity } from '../owner/OwnerIdentity'
import { createSyncStore } from '../state/createSyncStore'

/** What the client sends to start a deletion: where to come back, and its nonce. */
export interface DeletionStart {
  returnUrl?: unknown
  nonce?: unknown
}

const text = (value: unknown) => (typeof value === 'string' ? value : undefined)

/**
 * Starts deleting the signed-in account: the address of a sign-in with its
 * provider (Google's or Apple's, by the account), which must sign the same
 * account in again to confirm.
 */
export async function startAccountDeletion(
  env: Bindings,
  baseUrl: string,
  account: OwnerIdentity,
  start: DeletionStart
): Promise<string> {
  const flow = checkedSignIn(env, {
    provider: undefined,
    returnUrl: text(start.returnUrl),
    nonce: text(start.nonce),
    deleteSubject: account.subject,
  })
  return signInStartUrl(baseUrl, await sealSignInFlow(flow, createSyncStore(env).secret))
}
