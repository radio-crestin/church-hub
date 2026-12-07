import { isAllowedAdmin } from '../../admin/adminAllowlist'
import type { Bindings } from '../../types'
import { SyncError } from '../SyncError'
import type { OwnerIdentity } from './OwnerIdentity'
import { createTicket, verifyTicket } from './ownerTicket'

/** The web app's sign-in page: the only return address an admin ticket goes to. */
const WEB_SIGN_IN_PAGE = /\/login$/

/**
 * A Church Hub super admin's ticket (`cha_`, an hour), minted beside the
 * owner's at a Google sign-in only when the account is on the admin
 * allowlist and the sign-in returns to the web app's sign-in page (never
 * the PC's own receiver): the owner's ticket alone never carries an
 * admin's powers. Null otherwise.
 */
export async function adminTicketFor(
  env: Bindings,
  account: OwnerIdentity,
  returnUrl: URL,
  secret: string
): Promise<string | null> {
  if (!WEB_SIGN_IN_PAGE.test(returnUrl.pathname)) return null
  if (!isAllowedAdmin(env, { sub: account.googleSub, email: account.email })) return null
  return (await createTicket('admin', account, secret)).ticket
}

/**
 * The super admin behind an admin ticket: 401 when it is no valid admin
 * ticket, 403 not_admin once the account left the allowlist (checked on
 * every use).
 */
export async function verifyAdminTicket(
  env: Bindings,
  ticket: string | null,
  secret: string
): Promise<OwnerIdentity> {
  const account = await verifyTicket('admin', ticket, secret)
  if (!isAllowedAdmin(env, { sub: account.googleSub, email: account.email })) {
    throw new SyncError(403, 'not_admin', 'This account is no Church Hub admin any more')
  }
  return account
}
