import type { Bindings } from '../../types'
import { isAppleConfigured } from '../apple/appleSettings'
import type { AccountProvider } from '../../accounts/Accounts'
import { isEmailConfigured } from '../../accounts/email/emailSettings'
import { isGoogleConfigured } from '../../accounts/readAccountsSettings'

/**
 * The ways this backend signs accounts in, Apple first (Apple's guidelines
 * put it first), a code by email last; none where better-auth doesn't run.
 */
export function signInProviders(env: Bindings): AccountProvider[] {
  if (!env.ACCOUNTS || !env.BETTER_AUTH_SECRET) return []
  return [
    ...(isAppleConfigured(env) ? (['apple'] as const) : []),
    ...(isGoogleConfigured(env) ? (['google'] as const) : []),
    ...(isEmailConfigured(env) ? (['email'] as const) : []),
  ]
}
