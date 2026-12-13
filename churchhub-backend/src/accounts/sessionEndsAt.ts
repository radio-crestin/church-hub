import type { AccountSession } from './Accounts'
import { SESSION_SECONDS } from './accountsOptions'

/** A super admin's session: as long as the devices they open, then Google again. */
export const ADMIN_SESSION_SECONDS = 12 * 60 * 60

/**
 * When a session ends (unix seconds): a fixed time after its sign-in, 30
 * days, a super admin's 12 hours; never extended.
 */
export function sessionEndsAt(session: AccountSession, superAdmin: boolean): number {
  const lasts = superAdmin ? ADMIN_SESSION_SECONDS : SESSION_SECONDS
  return Math.floor(session.createdAt / 1000) + lasts
}
