import { ownerServiceUrl } from './ownerServiceUrl'
import { createLogger } from '../../../utils/logger'
import { toErrorMessage } from '../../../utils/toErrorMessage'
import { backendUrl } from '../../backend'

const logger = createLogger('sync')
const DEADLINE_MS = 3_000

/** Who signs an account in: Apple, Google, or a code sent by email. */
export type SignInProvider = 'apple' | 'google' | 'email'

const KNOWN: readonly SignInProvider[] = ['apple', 'google', 'email']
/** A service from before Apple (the legacy Worker), or one that doesn't answer: Google, as always. */
const GOOGLE_ONLY: SignInProvider[] = ['google']

/** Who the sync service signs the owner in with (its /sync/owner/providers), Apple first. */
export async function ownerSignInProviders(): Promise<SignInProvider[]> {
  const url = backendUrl('/sync/owner/providers', await ownerServiceUrl())
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(DEADLINE_MS),
    })
    if (!response.ok) return GOOGLE_ONLY
    const { providers } = (await response.json()) as { providers?: unknown }
    const offered = KNOWN.filter(
      (provider) => Array.isArray(providers) && providers.includes(provider),
    )
    return offered.length > 0 ? offered : GOOGLE_ONLY
  } catch (error) {
    logger.warning(`Sign-in providers not read: ${toErrorMessage(error)}`)
    return GOOGLE_ONLY
  }
}
