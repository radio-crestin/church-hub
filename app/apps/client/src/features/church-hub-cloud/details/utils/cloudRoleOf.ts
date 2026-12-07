import { isWebApp } from '~/config'
import type { AccountChurch } from '../service/accountChurch'
import type { ThisCloudDevice } from '../service/cloudDetailsApi'

/** Who this app is to the church on Church Hub Cloud. */
export type CloudRole =
  | { kind: 'owner' }
  | { kind: 'user'; name: string | null }
  | { kind: 'admin'; expiresAt: number | null }
  | { kind: 'computer' }

interface RoleInputs {
  device: ThisCloudDevice | undefined
  /** The church as the signed-in account's list has it. */
  church: AccountChurch | undefined
  accountEmail: string | null
  ownerEmail: string | null
  /** The church user this app is signed in as. */
  userName: string | null
}

/**
 * A Church Hub admin's access (until it ends), the church's owner, the
 * church computer itself, or one of its users.
 */
export function cloudRoleOf({
  device,
  church,
  accountEmail,
  ownerEmail,
  userName,
}: RoleInputs): CloudRole {
  if (device?.isAdmin || church?.access === 'admin') {
    return { kind: 'admin', expiresAt: device?.expiresAt ?? null }
  }
  if (church?.isOwner || (accountEmail && accountEmail === ownerEmail)) {
    return { kind: 'owner' }
  }
  if (!isWebApp) return { kind: 'computer' }
  return { kind: 'user', name: userName }
}
