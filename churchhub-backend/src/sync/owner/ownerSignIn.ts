import { type SignInRequest, checkedSignIn } from '../../accounts/checkedSignIn'
import { sealSignInFlow } from '../../accounts/signInFlow'
import { startSignIn } from '../../accounts/startSignIn'
import type { Bindings } from '../../types'
import { createSyncStore } from '../state/createSyncStore'

/**
 * Starts an owner sign-in (the PC's Church Hub Cloud, the web app): the
 * client's return address and nonce are sealed into the flow, then
 * better-auth signs the person in with Google (its account chooser) or
 * Apple. A PC that also wants cloud backup sends the hash of its backup
 * verifier (`backupChallenge`); released apps send neither it nor a
 * provider, and get Google.
 */
export async function startOwnerSignIn(
  env: Bindings,
  requestUrl: string,
  request: SignInRequest
): Promise<Response> {
  const sealed = await sealSignInFlow(checkedSignIn(env, request), createSyncStore(env).secret)
  return startSignIn(env, requestUrl, sealed)
}
