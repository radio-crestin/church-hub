import type { Bindings } from '../../types'
import type { OwnerIdentity } from '../owner/OwnerIdentity'
import type { SignInFlow } from '../../accounts/signInFlow'
import { answerUrl, failedSignIn } from '../owner/signInAnswer'
import { createSyncStore } from '../state/createSyncStore'
import { deleteAccount } from './deleteAccount'

/**
 * The account signed in again confirms its deletion: only
 * the one the deletion was started for (else `wrong_account`). It is
 * deleted, then Apple's grant revoked (`revoke`), and the client's page
 * told `deleted=1`, with `appleRevoke=failed` when Apple refused, so it
 * can say where the person ends it by hand.
 */
export async function deletionAnswer(
  env: Bindings,
  state: SignInFlow,
  account: OwnerIdentity,
  revoke?: () => Promise<boolean>
): Promise<string> {
  if (account.subject !== state.deleteSubject) return failedSignIn(state, 'wrong_account')
  await deleteAccount(createSyncStore(env), account)
  const params = new URLSearchParams({ nonce: state.nonce, deleted: '1' })
  if (revoke && !(await revoke())) params.set('appleRevoke', 'failed')
  return answerUrl(state.returnUrl, params)
}
