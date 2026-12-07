import { addDevice } from '../addDevice'
import { churchPrefix } from '../churchPrefix'
import type { OwnerIdentity } from '../owner/OwnerIdentity'
import type { SyncStore } from '../state/ChurchState'
import { readChurch } from '../state/readChurch'
import { SyncError } from '../SyncError'
import { memberUser } from './memberChurches'

/** What a browser needs to join the church, as a join link would give it. */
export interface MemberDevice {
  churchId: string
  deviceId: string
  token: string
  readUrl: string
  userName: string
}

/**
 * A device for this browser, for the user the signed-in Google account is
 * in the church (memberUser): the same as the PC's "Add a device", so it
 * shows in the church's device list and is revoked the same way, and the
 * user's permissions apply to it. 403 not_member for anyone else.
 */
export async function openMemberDevice(
  store: SyncStore,
  churchId: string,
  account: OwnerIdentity
): Promise<MemberDevice> {
  const church = await readChurch(store, churchId)
  const user = church ? memberUser(church.state, account) : null
  if (!church || !user) {
    throw new SyncError(403, 'not_member', 'This account is no user of the church')
  }
  const { deviceId, token } = await addDevice(store, churchId, {
    userId: user.id,
    name: `Web (${account.email})`,
  })
  const current = (await readChurch(store, churchId))?.state ?? church.state
  return {
    churchId,
    deviceId,
    token,
    readUrl: store.bucket.publicUrl(churchPrefix(churchId, current.pathSecret)),
    userName: user.name,
  }
}
