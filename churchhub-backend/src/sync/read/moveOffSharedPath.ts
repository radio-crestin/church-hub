import { finishPathMove } from '../finishPathMove'
import { type PathMove, movePathSecret } from '../movePathSecret'
import type { SyncStore } from '../state/ChurchState'
import type { ChurchVersion } from '../state/readChurch'
import { updateChurch } from '../state/updateChurch'

/**
 * Once per church: its devices used to read the bucket under the church's
 * path secret, whatever their rights. The church moves to a secret only
 * its PC is told, and its devices are given addresses of their own at
 * their next call (deviceReadUrl). A church nobody joined yet has nothing
 * to take back.
 */
export async function moveOffSharedPath(
  store: SyncStore,
  church: ChurchVersion
): Promise<ChurchVersion> {
  const { state, etag, result } = await updateChurch<PathMove>(
    store,
    church.state.id,
    async (next) => {
      if (next.ownReadAddresses) return null
      next.ownReadAddresses = true
      const shared = next.devices.some((device) => !device.isServer)
      const move = shared
        ? await movePathSecret(store.bucket, next)
        : { oldPrefix: '', undo: async () => {} }
      return { next, result: move, undo: move.undo }
    },
    church
  )
  if (result?.oldPrefix) await finishPathMove(store, state, etag)
  return { state, etag }
}
