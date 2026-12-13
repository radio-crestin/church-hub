import { memberPrefix } from '../../sync/members/memberIndex'
import { listOwnerMarkers } from '../../sync/owner/ownerIndex'
import type { SyncStore } from '../../sync/state/ChurchState'

/** Whether a church already knows `email`: it owns one, or is on one's user list (their markers). */
export async function isKnownAddress(store: SyncStore, email: string): Promise<boolean> {
  const [owned, member] = await Promise.all([
    listOwnerMarkers(store, email),
    memberPrefix(store, email).then((prefix) => store.states.list(prefix)),
  ])
  return owned.length > 0 || member.length > 0
}
