import { signInProviders } from './signInProviders'
import { type SignInStart, startWebSignIn } from './webSignIn'

/**
 * A sign-in started from no button (`?signin`, a church's page, an old
 * link): straight to the provider when the backend offers one alone (true:
 * the browser leaves); false when there is a choice to show first.
 */
export async function signInWithOnlyProvider(
  start: Partial<SignInStart>,
): Promise<boolean> {
  const providers = await signInProviders()
  if (providers.length !== 1) return false
  startWebSignIn(providers[0], start)
  return true
}
