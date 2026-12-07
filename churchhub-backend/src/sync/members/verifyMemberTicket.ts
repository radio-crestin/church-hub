import { verifyAdminTicket } from '../owner/adminTicket'
import type { OwnerIdentity } from '../owner/OwnerIdentity'
import { ticketKind, verifyTicket } from '../owner/ownerTicket'
import type { Bindings } from '../../types'

/**
 * The account a member route acts for, and whether as a Church Hub super
 * admin: any ticket of a Google sign-in (owner's, admin's) or of the web
 * app's kept sign-in (member's, memberAdmin's). The admin kinds give a
 * super admin's powers while the account is on the allowlist (403
 * not_admin once off it); anything else is refused with 401.
 */
export async function verifyMemberTicket(
  env: Bindings,
  ticket: string | null,
  secret: string
): Promise<{ account: OwnerIdentity; superAdmin: boolean }> {
  const kind = ticketKind(ticket) ?? 'owner'
  if (kind === 'admin' || kind === 'memberAdmin') {
    return { account: await verifyAdminTicket(env, ticket, secret, kind), superAdmin: true }
  }
  return { account: await verifyTicket(kind, ticket, secret), superAdmin: false }
}
