import { deletionAnswer } from '../account/deletionAnswer'
import type { Bindings } from '../../types'
import type { OwnerIdentity } from './OwnerIdentity'
import type { OwnerOAuthState } from './sealOAuthState'
import { signedInAnswer } from './signInAnswer'

/**
 * What a provider's callback answers for the account it verified: the
 * deletion this sign-in confirms (`revoke` ends Apple's grant too), else
 * the sign-in's tickets.
 */
export function answerSignIn(
  env: Bindings,
  state: OwnerOAuthState,
  account: OwnerIdentity,
  secret: string,
  revoke?: () => Promise<boolean>
): Promise<string> {
  if (state.deleteSubject) return deletionAnswer(env, state, account, revoke)
  return signedInAnswer(env, state, account, secret)
}
