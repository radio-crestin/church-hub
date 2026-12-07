import type { AuditEntry } from '../../admin/auditLog'
import { addDevice } from '../addDevice'
import { churchPrefix } from '../churchPrefix'
import type { OwnerIdentity } from '../owner/OwnerIdentity'
import { revokeDevice } from '../revokeDevice'
import type { ChurchState, SyncStore, UserRecord } from '../state/ChurchState'
import { readChurch } from '../state/readChurch'
import { SyncError } from '../SyncError'
import { type ChurchAccess, firstSuperAdmin } from './describeChurch'
import { markAdminDevice, unmarkAdminDevice } from './adminDeviceIndex'
import { memberUser } from './memberChurches'

/** How long a device a super admin opens lasts: one working session. */
export const ADMIN_DEVICE_TTL_SECONDS = 12 * 60 * 60

/** What a browser needs to join the church, as a join link would give it. */
export interface MemberDevice {
  churchId: string
  deviceId: string
  token: string
  readUrl: string
  userName: string
  access: ChurchAccess
  /** Unix seconds its token expires at; null: never (a user's own device). */
  expiresAt: number | null
}

/**
 * For a Church Hub super admin: the audit log to write the opening to.
 * Asked for before the device is made, so an unconfigured log (503)
 * refuses the opening instead of leaving it unrecorded.
 */
export type OpenAudit = () => (entry: AuditEntry) => Promise<void>

/** The device's name in the church's list: who opened it, and how. */
export const deviceName = (access: ChurchAccess, email: string) =>
  access === 'admin' ? `Church Hub admin — ${email}` : `Web (${email})`

/** Whom the account opens the church as, and how it reaches it. */
function whoOpens(
  state: ChurchState,
  account: OwnerIdentity,
  isSuperAdmin: boolean
): { user: UserRecord; access: ChurchAccess } {
  const member = memberUser(state, account)
  if (member) return { user: member, access: 'member' }
  if (!isSuperAdmin) {
    throw new SyncError(403, 'not_member', 'This account is no user of the church')
  }
  const admin = firstSuperAdmin(state)
  if (!admin) {
    throw new SyncError(409, 'no_super_admin', 'The church has no active super admin to open it as')
  }
  return { user: admin, access: 'admin' }
}

/**
 * A device for this browser: as the account's user in the church
 * (memberUser), or, for a Church Hub super admin (signed in with an admin
 * ticket) who is none, as the church's first active super admin (full
 * access), named after the admin, lasting ADMIN_DEVICE_TTL_SECONDS while
 * the account stays on the allowlist, marked for the sweep and written to
 * the admin audit log; the church sees it in its device list and revokes
 * it like any other. 403 not_member for anyone else.
 */
export async function openMemberDevice(
  store: SyncStore,
  churchId: string,
  account: OwnerIdentity,
  admin: { audit: OpenAudit } | null
): Promise<MemberDevice> {
  const church = await readChurch(store, churchId)
  if (!church) {
    throw admin
      ? new SyncError(404, 'not_found', 'No such church')
      : new SyncError(403, 'not_member', 'This account is no user of the church')
  }
  const { user, access } = whoOpens(church.state, account, admin !== null)
  const audit = access === 'admin' ? admin?.audit() : null
  const name = deviceName(access, account.email)
  const expiresAt = audit ? Math.floor(Date.now() / 1000) + ADMIN_DEVICE_TTL_SECONDS : null
  const { deviceId, token } = await addDevice(store, churchId, {
    userId: user.id,
    name,
    ...(expiresAt && { admin: { account, expiresAt } }),
  })
  if (audit && expiresAt) {
    const marker = { churchId, deviceId, ...account, expiresAt }
    await markAdminDevice(store, marker)
      .then(() =>
        audit({
          at: Date.now(),
          admin: account.email,
          action: 'open_church',
          target: churchId,
          status: 201,
          after: { deviceId, deviceName: name, userName: user.name, expiresAt },
        })
      )
      .catch(async (error) => {
        // Unrecorded, the opening doesn't stand.
        await revokeDevice(store, churchId, deviceId)
        await unmarkAdminDevice(store, churchId, deviceId)
        throw error
      })
  }
  const current = (await readChurch(store, churchId))?.state ?? church.state
  return {
    churchId,
    deviceId,
    token,
    readUrl: store.bucket.publicUrl(churchPrefix(churchId, current.pathSecret)),
    userName: user.name,
    access,
    expiresAt,
  }
}
