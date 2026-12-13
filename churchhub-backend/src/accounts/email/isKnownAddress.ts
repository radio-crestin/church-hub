import { hasSignedIn } from '../../sync/members/webSessionGeneration'
import { listOwnerMarkers } from '../../sync/owner/ownerIndex'
import type { SyncStore } from '../../sync/state/ChurchState'

/**
 * Whether the address has proven itself here: it owns a church, or it has
 * signed in before. A church's user list is no proof (the church writes
 * it, unverified), so it never draws on the reserve.
 */
export async function isKnownAddress(store: SyncStore, email: string): Promise<boolean> {
  const [owned, signedIn] = await Promise.all([listOwnerMarkers(store, email), hasSignedIn(store, email)])
  return owned.length > 0 || signedIn
}
