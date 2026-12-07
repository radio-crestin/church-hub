import { createSignedToken, readSignedToken } from '../../backup/auth/signedToken'
import type { OwnerIdentity } from '../owner/OwnerIdentity'

/** How long a member's web session lasts after a Google sign-in. */
export const MEMBER_WEB_SESSION_SECONDS = 30 * 24 * 60 * 60
/** A super admin's: as long as the devices they open (then Google again). */
export const ADMIN_WEB_SESSION_SECONDS = 12 * 60 * 60

/**
 * This browser signed in on the web app: the Google account, whether it
 * signed in as a Church Hub super admin, and when that ends. It proves
 * nothing by itself on the member routes: it only mints the hour-long
 * tickets they take (renewWebSession).
 */
export interface WebSession {
  sub: string
  email: string
  admin: boolean
  /** Unix seconds. */
  exp: number
}

/** A signed session (SYNC_SECRET) for an account that just signed in with Google. */
export async function createWebSession(
  account: OwnerIdentity,
  admin: boolean,
  secret: string
): Promise<{ token: string; session: WebSession }> {
  const lasts = admin ? ADMIN_WEB_SESSION_SECONDS : MEMBER_WEB_SESSION_SECONDS
  const session: WebSession = {
    sub: account.googleSub,
    email: account.email,
    admin,
    exp: Math.floor(Date.now() / 1000) + lasts,
  }
  return { token: await createSignedToken('chws', session, secret), session }
}

/** The session behind a cookie's value; null when forged or expired. */
export const readWebSession = (token: string | undefined, secret: string) =>
  readSignedToken<WebSession>('chws', token, secret)
