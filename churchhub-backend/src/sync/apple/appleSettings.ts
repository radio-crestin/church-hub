import type { Bindings } from '../../types'
import { SyncError } from '../SyncError'

const APPLE = 'https://appleid.apple.com'

/** Sign in with Apple's settings (APPLE_*), and Apple's endpoints (a test's stand-in may replace them). */
export interface AppleSettings {
  secret: string
  teamId: string
  /** The Services ID: the web flow's client id. */
  servicesId: string
  /** The app's bundle id: its native sign-in's client id and its notifications' audience. */
  bundleId: string | null
  keyId: string
  /** The Sign in with Apple key (.p8, PEM). */
  privateKey: string
  redirectUri: string
  authUrl: string
  tokenUrl: string
  keysUrl: string
  revokeUrl: string
}

/** Whether this backend can sign in with Apple at all. */
export const isAppleConfigured = (env: Bindings): boolean =>
  Boolean(
    env.SYNC_SECRET &&
      env.APPLE_TEAM_ID &&
      env.APPLE_SERVICES_ID &&
      env.APPLE_KEY_ID &&
      env.APPLE_PRIVATE_KEY
  )

/**
 * The settings, or 503 not_configured. The callback is APPLE_REDIRECT_URI
 * (the one return URL registered on the Services ID) whatever base the
 * sign-in started on: its state travels sealed, no cookie ties it to a host.
 */
export function appleSettings(env: Bindings, baseUrl: string): AppleSettings {
  if (!isAppleConfigured(env)) {
    throw new SyncError(503, 'not_configured', 'Sign in with Apple is not configured')
  }
  return {
    secret: env.SYNC_SECRET as string,
    teamId: env.APPLE_TEAM_ID as string,
    servicesId: env.APPLE_SERVICES_ID as string,
    bundleId: env.APPLE_BUNDLE_ID || null,
    keyId: env.APPLE_KEY_ID as string,
    privateKey: (env.APPLE_PRIVATE_KEY as string).replace(/\\n/g, '\n'),
    redirectUri: env.APPLE_REDIRECT_URI || `${baseUrl}/sync/apple/callback`,
    authUrl: env.APPLE_AUTH_URL || `${APPLE}/auth/authorize`,
    tokenUrl: env.APPLE_TOKEN_URL || `${APPLE}/auth/token`,
    keysUrl: env.APPLE_KEYS_URL || `${APPLE}/auth/keys`,
    revokeUrl: env.APPLE_REVOKE_URL || `${APPLE}/auth/revoke`,
  }
}
