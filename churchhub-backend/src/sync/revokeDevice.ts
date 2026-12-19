import { finishPathMove } from './finishPathMove'
import { movePathSecret } from './movePathSecret'
import type { ChurchState, SyncStore } from './state/ChurchState'
import { updateChurch } from './state/updateChurch'
import { SyncError } from './SyncError'

/**
 * Revokes a device: its writes are refused from the next request, and the
 * path secret rotates in the same state write, since the device still
 * knows the old read path. The church server's own token is not revoked
 * this way (T-172: recovery). A device already revoked stays as it is and
 * answers the same, so a revoke sent again (its first answer lost on the
 * way) succeeds. Returns the state after the rotation, and whether this
 * call revoked it.
 */
export async function revokeDevice(
  store: SyncStore,
  churchId: string,
  deviceId: string
): Promise<{ state: ChurchState; revoked: boolean }> {
  const { state, etag, result } = await updateChurch(
    store,
    churchId,
    async (church) => {
      const device = church.devices.find((candidate) => candidate.id === deviceId)
      if (!device) throw new SyncError(404, 'not_found', 'No such device')
      if (device.isServer) {
        throw new SyncError(
          400,
          'server_device',
          'The church server cannot be revoked'
        )
      }
      if (device.revokedAt !== null) return null
      device.revokedAt = Math.floor(Date.now() / 1000)
      const move = await movePathSecret(store.bucket, church)
      return { next: church, result: device.id, undo: move.undo }
    }
  )
  if (result !== null) await finishPathMove(store, state, etag)
  return { state, revoked: result !== null }
}
