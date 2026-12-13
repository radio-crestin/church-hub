import type { Bindings } from '../../types'
import type { OwnerIdentity } from '../owner/OwnerIdentity'
import { startOwnerSignIn } from '../owner/ownerSignIn'

/** What the client sends to start a deletion: where to come back, and its nonce. */
export interface DeletionStart {
  returnUrl?: unknown
  nonce?: unknown
}

const text = (value: unknown) => (typeof value === 'string' ? value : undefined)

/**
 * Starts deleting the signed-in account: the address of its provider's
 * sign-in (Google's or Apple's, by the account), which must sign the same
 * account in again to confirm. Apple's answer also gives the token its
 * grant is revoked with.
 */
export function startAccountDeletion(
  env: Bindings,
  baseUrl: string,
  account: OwnerIdentity,
  start: DeletionStart
): Promise<string> {
  return startOwnerSignIn(env, baseUrl, {
    provider: undefined,
    returnUrl: text(start.returnUrl),
    nonce: text(start.nonce),
    deleteSubject: account.subject,
  })
}
