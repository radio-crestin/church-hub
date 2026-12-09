import type { SyncStore } from '../sync/state/ChurchState'
import type { ChurchVersion } from '../sync/state/readChurch'
import { updateChurch } from '../sync/state/updateChurch'

/** Forgets a screen link (revoked), and any expired; whether it was kept. */
export async function dropScreenLink(
  store: SyncStore,
  church: ChurchVersion,
  tokenHash: string
): Promise<boolean> {
  const { result } = await updateChurch(
    store,
    church.state.id,
    async (current) => {
      const links = current.screenLinks ?? []
      const now = Date.now()
      const kept = links.filter((link) => link.tokenHash !== tokenHash && link.expiresAt > now)
      if (kept.length === links.length) return null
      const removed = links.some((link) => link.tokenHash === tokenHash)
      return { next: { ...current, screenLinks: kept }, result: removed }
    },
    church
  )
  return result ?? false
}
