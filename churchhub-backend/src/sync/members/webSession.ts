import { createSignedToken, readSignedToken } from '../../backup/auth/signedToken'
import type { OwnerIdentity } from '../owner/OwnerIdentity'
import type { SyncStore } from '../state/ChurchState'
import { currentSessionGeneration } from './webSessionGeneration'

/** How long a member's web session lasts after a Google sign-in. */
export const MEMBER_WEB_SESSION_SECONDS = 30 * 24 * 60 * 60
/** A super admin's: as long as the devices they open (then Google again). */
export const ADMIN_WEB_SESSION_SECONDS = 12 * 60 * 60

/**
 * This browser signed in on the web app: the Google account, whether it
 * signed in as a Church Hub super admin, the account's session generation
 * it was made in (webSessionGeneration) and when it ends: a fixed time
 * from the Google sign-in, never extended (the cookie is never re-issued,
 * and what it renews can't make another session). It proves nothing by
 * itself on the member routes: it only mints the hour-long member tickets
 * they take (routes/memberSession.ts).
 */
export interface WebSession {
  sub: string
  email: string
  admin: boolean
  /** The account's generation it was made in (absent before generations: 0). */
  gen?: number
  /** Unix seconds. */
  exp: number
}

/** A signed session (SYNC_SECRET) for an account that just signed in with Google. */
export async function createWebSession(
  store: SyncStore,
  account: OwnerIdentity,
  admin: boolean
): Promise<{ token: string; session: WebSession }> {
  const lasts = admin ? ADMIN_WEB_SESSION_SECONDS : MEMBER_WEB_SESSION_SECONDS
  const session: WebSession = {
    sub: account.googleSub,
    email: account.email,
    admin,
    gen: await currentSessionGeneration(store, account.googleSub),
    exp: Math.floor(Date.now() / 1000) + lasts,
  }
  return { token: await createSignedToken('chws', session, store.secret), session }
}

/** The session behind a cookie's value; null when forged or expired. */
export const readWebSession = (token: string | undefined, secret: string) =>
  readSignedToken<WebSession>('chws', token, secret)

/** The session behind a cookie's value while it lasts and the account hasn't signed out since; else null. */
export async function readLiveWebSession(
  store: SyncStore,
  token: string | undefined
): Promise<WebSession | null> {
  const session = await readWebSession(token, store.secret)
  if (!session) return null
  const current = await currentSessionGeneration(store, session.sub)
  return (session.gen ?? 0) === current ? session : null
}
