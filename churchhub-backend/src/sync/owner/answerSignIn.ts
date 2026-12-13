import { deletionAnswer } from '../account/deletionAnswer'
import type { Bindings } from '../../types'
import type { SignedInAccount } from './OwnerIdentity'
import type { SignInFlow } from '../../accounts/signInFlow'
import { signedInAnswer } from './signInAnswer'

/**
 * What a finished sign-in answers for the account it signed in: the
 * deletion this sign-in confirms (`revoke` ends Apple's grant too), else
 * the sign-in's tickets.
 */
export function answerSignIn(
  env: Bindings,
  state: SignInFlow,
  account: SignedInAccount,
  secret: string,
  revoke?: () => Promise<boolean>
): Promise<string> {
  if (state.deleteSubject) return deletionAnswer(env, state, account, revoke)
  return signedInAnswer(env, state, account, secret)
}
