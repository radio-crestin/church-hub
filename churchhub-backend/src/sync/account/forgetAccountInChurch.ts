import { finishPathMove } from '../finishPathMove'
import { unmarkAdminDevice } from '../members/adminDeviceIndex'
import { movePathSecret } from '../movePathSecret'
import type { OwnerIdentity } from '../owner/OwnerIdentity'
import type { ChurchState, SyncStore } from '../state/ChurchState'
import { updateChurch } from '../state/updateChurch'
import { SyncError } from '../SyncError'
import { isAccountDevice } from './accountDevices'

/** What a church gave up of a deleted account. */
export interface ForgottenInChurch {
  devices: number
  ownership: boolean
  /** Its email still owns the church, through another account (Google and Apple alike). */
  emailStillOwns: boolean
}

/** Removes the account's devices, ownership and offer from `church`; false: none. */
function letGo(church: ChurchState, account: OwnerIdentity) {
  const devices = church.devices.filter(isAccountDevice(account))
  const ownership = church.owner?.googleSub === account.subject
  const offered = church.pendingOwnerEmail === account.email
  if (devices.length === 0 && !ownership && !offered) return null
  church.devices = church.devices.filter((device) => !devices.includes(device))
  if (ownership) church.owner = null
  if (offered) church.pendingOwnerEmail = null
  church.updatedAt = Math.floor(Date.now() / 1000)
  return { deviceIds: devices.map((device) => device.id), ownership }
}

/**
 * A church lets go of a deleted account: the devices the account opened
 * are removed (the read path moves, since they knew it), its ownership
 * and a transfer offered to its email end. Everything else stays the
 * church's: its data, its users (the email its admin typed on one
 * included) and its other devices. An ownerless church goes on as it
 * was; its server can claim it again. A church gone already is skipped.
 */
export async function forgetAccountInChurch(
  store: SyncStore,
  churchId: string,
  account: OwnerIdentity
): Promise<ForgottenInChurch> {
  let changed
  try {
    changed = await updateChurch(store, churchId, async (church) => {
      const gone = letGo(church, account)
      if (!gone) return null
      const move = gone.deviceIds.length > 0 ? await movePathSecret(store.bucket, church) : null
      return { next: church, result: gone, undo: move?.undo }
    })
  } catch (error) {
    if (error instanceof SyncError && error.status === 404) {
      return { devices: 0, ownership: false, emailStillOwns: false }
    }
    throw error
  }
  const deviceIds = changed.result?.deviceIds ?? []
  if (deviceIds.length > 0) {
    await finishPathMove(store, changed.state, changed.etag)
    await Promise.all(deviceIds.map((deviceId) => unmarkAdminDevice(store, churchId, deviceId)))
  }
  return {
    devices: deviceIds.length,
    ownership: changed.result?.ownership ?? false,
    emailStillOwns: changed.state.owner?.email === account.email,
  }
}
