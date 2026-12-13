import { type AppleSettings, appleSettings, isAppleConfigured } from '../sync/apple/appleSettings'
import { type EmailSettings, emailSettings, isEmailConfigured } from './email/emailSettings'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'

/** Google's OAuth client (the same one YouTube and Drive use). */
export interface GoogleSettings {
  clientId: string
  clientSecret: string
  /** A test's stand-in for Google's account chooser (default: Google). */
  authUrl?: string
}

/** Whether Google can sign people in here: the OAuth client's id and secret. */
export const isGoogleConfigured = (env: Bindings): boolean =>
  Boolean(env.YOUTUBE_CLIENT_ID && env.YOUTUBE_CLIENT_SECRET)

/** What better-auth runs with on this backend. */
export interface AccountsSettings {
  /** BETTER_AUTH_SECRET: encrypts the session, state and account cookies. */
  secret: string
  google: GoogleSettings | null
  apple: AppleSettings | null
  /** Email sign-in codes, sent through Telnyx. */
  email: EmailSettings | null
  /** The web apps (ALLOWED_ORIGINS) and Apple's form post, beside this base's own origin. */
  trustedOrigins: string[]
}

/** The settings, or 503 not_configured without BETTER_AUTH_SECRET or any provider. */
export function readAccountsSettings(env: Bindings): AccountsSettings {
  const google = isGoogleConfigured(env)
    ? {
        clientId: env.YOUTUBE_CLIENT_ID,
        clientSecret: env.YOUTUBE_CLIENT_SECRET,
        authUrl: env.GOOGLE_AUTH_URL || undefined,
      }
    : null
  const apple = isAppleConfigured(env) ? appleSettings(env) : null
  const email = isEmailConfigured(env) ? emailSettings(env) : null
  if (!env.BETTER_AUTH_SECRET || (!google && !apple && !email)) {
    throw new SyncError(503, 'not_configured', 'Sign-in is not configured')
  }
  const webApps = (env.ALLOWED_ORIGINS ?? '').split(',').map((origin) => origin.trim())
  return {
    secret: env.BETTER_AUTH_SECRET,
    google,
    apple,
    email,
    trustedOrigins: [...webApps, ...(apple ? [new URL(apple.authUrl).origin] : [])].filter(Boolean),
  }
}
