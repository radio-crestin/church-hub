import type { Bindings } from '../../types'
import { isAppleConfigured } from '../apple/appleSettings'
import type { SocialProvider } from '../../accounts/Accounts'
import { isGoogleConfigured } from '../../accounts/readAccountsSettings'

/**
 * The providers this backend signs accounts in with, Apple first (Apple's
 * guidelines put it first); none where better-auth doesn't run.
 */
export function signInProviders(env: Bindings): SocialProvider[] {
  if (!env.ACCOUNTS || !env.BETTER_AUTH_SECRET) return []
  return [
    ...(isAppleConfigured(env) ? (['apple'] as const) : []),
    ...(isGoogleConfigured(env) ? (['google'] as const) : []),
  ]
}
