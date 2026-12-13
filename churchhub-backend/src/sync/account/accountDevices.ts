import { deviceName } from '../members/openMemberDevice'
import type { DeviceRecord } from '../state/ChurchState'
import type { OwnerIdentity } from '../owner/OwnerIdentity'

/**
 * The devices of a church the account opened itself on the web app: its
 * user's (`Web (<email>)`), or, for a super admin, the ones bound to its
 * email and those they made. Never the church server, nor a device the church
 * gave its user another way (a phone paired with the PC).
 */
export const isAccountDevice =
  (account: OwnerIdentity) =>
  (device: DeviceRecord): boolean =>
    !device.isServer &&
    (device.name === deviceName('member', account.email) ||
      device.name === deviceName('admin', account.email) ||
      device.admin?.email === account.email)
