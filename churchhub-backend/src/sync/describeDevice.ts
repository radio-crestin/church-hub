import { ensureChurchAddress } from '../churchProfile/ensureChurchAddress'
import { deviceAccount } from './deviceAccount'
import type { SyncStore } from './state/ChurchState'
import type { ChurchVersion } from './state/readChurch'
import type { SyncCaller } from './types'

/**
 * The device behind a token as GET …/device answers it: the device, its
 * user, whether a Church Hub super admin opened it, the church's name and
 * address (given now when it has none yet), and where its PC answers.
 */
export async function describeDevice(
  store: SyncStore,
  found: ChurchVersion,
  who: SyncCaller
) {
  const { church, slug } = await ensureChurchAddress(store, found)
  const { profile, pcRoom } = church.state
  return {
    deviceId: who.deviceId,
    userId: who.userId,
    isServer: who.isServer,
    isAdmin: who.admin !== null,
    expiresAt: who.admin?.expiresAt ?? null,
    // What the web app names it by, and its address (/<slug>/…), followed on a rename.
    church: { name: profile?.name ?? null, slug },
    // Absent: the PC never said (an older version); its devices keep their link's.
    ...(pcRoom !== undefined && { pc: pcRoom }),
    account: deviceAccount(church.state, who.userId),
  }
}
