import type { ScreenLinkRecord, SyncStore } from '../sync/state/ChurchState'
import type { ChurchVersion } from '../sync/state/readChurch'
import { updateChurch } from '../sync/state/updateChurch'
import { SyncError } from '../sync/SyncError'
import { MAX_SCREEN_LINKS } from './constants'

/**
 * Keeps a screen link (replacing one with the same token), dropping the
 * expired ones; 409 too_many past MAX_SCREEN_LINKS standing.
 */
export async function keepScreenLink(
  store: SyncStore,
  church: ChurchVersion,
  link: ScreenLinkRecord
): Promise<ChurchVersion> {
  const { state, etag } = await updateChurch(
    store,
    church.state.id,
    async (current) => {
      const now = Date.now()
      const others = (current.screenLinks ?? []).filter(
        (kept) => kept.expiresAt > now && kept.tokenHash !== link.tokenHash
      )
      if (others.length >= MAX_SCREEN_LINKS) {
        throw new SyncError(409, 'too_many', 'Too many screen links stand: revoke some first')
      }
      return { next: { ...current, screenLinks: [...others, link] }, result: true }
    },
    church
  )
  return { state, etag }
}
