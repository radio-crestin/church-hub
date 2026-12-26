import { createDeviceToken } from './createDeviceToken'
import { markDevice } from './deviceIndex'
import { randomId } from './randomId'
import type { ChurchState, SyncStore } from './state/ChurchState'
import type { ChurchVersion } from './state/readChurch'
import { updateChurch } from './state/updateChurch'
import { SyncError } from './SyncError'

/**
 * Mints a device token bound to one of the church's users, so that user's
 * permissions apply to everything the device writes. The token is returned
 * once; only its hash is kept. A deactivated user gets none, once the church
 * revokes devices with their user. `first`: the state the caller has just
 * read (saves reading it again). Returns the state as written.
 */
export async function addDevice(
  store: SyncStore,
  churchId: string,
  input: {
    userId: string
    name: string
    /** A super admin's opening: who, and until when (unix seconds). */
    admin?: { account: { googleSub: string; email: string }; expiresAt: number }
  },
  first?: ChurchVersion
): Promise<{ deviceId: string; token: string; state: ChurchState }> {
  const deviceId = randomId(12)
  const { token, tokenHash } = await createDeviceToken(store.secret)
  const { state } = await updateChurch(store, churchId, async (church) => {
    const user = church.users.find((candidate) => candidate.id === input.userId)
    if (!user) {
      throw new SyncError(400, 'unknown_user', 'No such user in this church')
    }
    // Its device would be revoked at once (revokeDevicesOfInactiveUsers).
    if (!user.isActive) {
      throw new SyncError(400, 'inactive_user', 'This user is deactivated')
    }
    church.devices.push({
      id: deviceId,
      tokenHash,
      userId: input.userId,
      name: input.name,
      isServer: false,
      createdAt: Math.floor(Date.now() / 1000),
      revokedAt: null,
      ...(input.admin && {
        admin: input.admin.account,
        expiresAt: input.admin.expiresAt,
      }),
    })
    return { next: church, result: deviceId }
  }, first)
  // An admin's opening is a browser's, for hours: it keeps its church itself.
  if (!input.admin) await markDevice(store, tokenHash, churchId)
  return { deviceId, token, state }
}
