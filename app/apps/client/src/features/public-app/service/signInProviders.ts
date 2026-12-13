import { CURRENT_BACKEND_URL } from './currentBackendUrl'

/** Who signs an account in. */
export type SignInProvider = 'apple' | 'google'

const KNOWN: readonly SignInProvider[] = ['apple', 'google']
/** A backend from before Apple, or one that doesn't answer: Google, as always. */
const GOOGLE_ONLY: SignInProvider[] = ['google']
const DEADLINE_MS = 3_000

let asked: Promise<SignInProvider[]> | null = null

async function fetchProviders(): Promise<SignInProvider[]> {
  const response = await fetch(`${CURRENT_BACKEND_URL}/sync/owner/providers`, {
    signal: AbortSignal.timeout(DEADLINE_MS),
  })
  if (!response.ok) return GOOGLE_ONLY
  const { providers } = (await response.json()) as { providers?: unknown }
  const offered = KNOWN.filter(
    (provider) => Array.isArray(providers) && providers.includes(provider),
  )
  return offered.length > 0 ? offered : GOOGLE_ONLY
}

/**
 * The providers the backend signs accounts in with, Apple first, asked once
 * per page load.
 */
export function signInProviders(): Promise<SignInProvider[]> {
  asked ??= fetchProviders().catch(() => GOOGLE_ONLY)
  return asked
}
