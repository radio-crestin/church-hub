import type { Bindings } from '../../types'
import { SyncError } from '../SyncError'

const APPLE = 'https://appleid.apple.com'

/**
 * Sign in with Apple's settings (APPLE_*), and the Apple endpoints our own
 * code calls (a test's stand-in may replace them). better-auth swaps
 * Apple's codes itself (createAccounts).
 */
export interface AppleSettings {
  teamId: string
  /** The Services ID: the web flow's client id. */
  servicesId: string
  /** The app's bundle id: its native sign-in's client id and its notifications' audience. */
  bundleId: string | null
  keyId: string
  /** The Sign in with Apple key (.p8, PEM). */
  privateKey: string
  authUrl: string
  keysUrl: string
  revokeUrl: string
}

/** Whether this backend can sign in with Apple at all. */
export const isAppleConfigured = (env: Bindings): boolean =>
  Boolean(env.APPLE_TEAM_ID && env.APPLE_SERVICES_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY)

/** The settings, or 503 not_configured. */
export function appleSettings(env: Bindings): AppleSettings {
  if (!isAppleConfigured(env)) {
    throw new SyncError(503, 'not_configured', 'Sign in with Apple is not configured')
  }
  return {
    teamId: env.APPLE_TEAM_ID as string,
    servicesId: env.APPLE_SERVICES_ID as string,
    bundleId: env.APPLE_BUNDLE_ID || null,
    keyId: env.APPLE_KEY_ID as string,
    privateKey: (env.APPLE_PRIVATE_KEY as string).replace(/\\n/g, '\n'),
    authUrl: env.APPLE_AUTH_URL || `${APPLE}/auth/authorize`,
    keysUrl: env.APPLE_KEYS_URL || `${APPLE}/auth/keys`,
    revokeUrl: env.APPLE_REVOKE_URL || `${APPLE}/auth/revoke`,
  }
}
