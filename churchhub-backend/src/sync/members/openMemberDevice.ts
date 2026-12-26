import type { AppendAudit } from '../../admin/openAuditLog'
import { addDevice } from '../addDevice'
import { type DeviceAccount, deviceAccount } from '../deviceAccount'
import type { OwnerIdentity } from '../owner/OwnerIdentity'
import { deviceReadUrl } from '../read/deviceReadUrl'
import type { ChurchState, SyncStore, UserRecord } from '../state/ChurchState'
import { readChurch } from '../state/readChurch'
import { SyncError } from '../SyncError'
import type { DebugTimer } from '../../utils/debugTimer'
import { type ChurchAccess, firstSuperAdmin } from './describeChurch'
import { addAdminDevice } from './addAdminDevice'
import { memberUser } from './memberChurches'

/** How long a device a super admin opens lasts: one working session. */
export const ADMIN_DEVICE_TTL_SECONDS = 12 * 60 * 60

/** What a browser needs to join the church, as a join link would give it. */
export interface MemberDevice {
  churchId: string
  deviceId: string
  token: string
  readUrl: string
  /** The user it is bound to: what the device's own `GET …/device` answers. */
  userId: string
  userName: string
  access: ChurchAccess
  /** Unix seconds its token expires at; null: never (a user's own device). */
  expiresAt: number | null
  /** The user and its role: the browser signs in with them before its first sync. */
  account: DeviceAccount | null
}

/**
 * For a Church Hub super admin: the audit log to write the opening to.
 * Asked for before the device is made, so an unconfigured log (503)
 * refuses the opening instead of leaving it unrecorded.
 */
export type OpenAudit = () => AppendAudit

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
 * it like any other. 403 not_member for anyone else. `base`: publicBaseUrl.
 */
export async function openMemberDevice(
  store: SyncStore,
  churchId: string,
  account: OwnerIdentity,
  admin: { audit: OpenAudit } | null,
  base: string,
  timer: Pick<DebugTimer, 'mark'> = { mark: () => {} }
): Promise<MemberDevice> {
  const church = await readChurch(store, churchId)
  timer.mark('state read')
  if (!church) {
    throw admin
      ? new SyncError(404, 'not_found', 'No such church')
      : new SyncError(403, 'not_member', 'This account is no user of the church')
  }
  const { user, access } = whoOpens(church.state, account, admin !== null)
  const audit = access === 'admin' ? admin?.audit() : null
  const name = deviceName(access, account.email)
  const expiresAt = audit ? Math.floor(Date.now() / 1000) + ADMIN_DEVICE_TTL_SECONDS : null
  const { deviceId, token, state } =
    audit && expiresAt
      ? await addAdminDevice(
          store,
          churchId,
          {
            userId: user.id,
            name,
            admin: { account: { googleSub: account.subject, email: account.email }, expiresAt },
            audit,
            action: 'open_church',
            after: { userName: user.name },
          },
          church
        )
      : await addDevice(store, churchId, { userId: user.id, name }, church)
  timer.mark(audit ? 'device written, marked and audited' : 'device written')
  return {
    churchId,
    deviceId,
    token,
    readUrl: await deviceReadUrl(store, state, { deviceId, isServer: false }, base),
    userId: user.id,
    userName: user.name,
    access,
    expiresAt,
    account: deviceAccount(state, user.id),
  }
}
