import type { ChurchState } from '../state/ChurchState'
import { SyncError } from '../SyncError'
import type { OwnerIdentity } from './OwnerIdentity'
import { isOwnedBy } from './isOwnedBy'

/** 403 unless the signed-in account owns the church. */
export function requireOwner(state: ChurchState, owner: OwnerIdentity): void {
  if (!isOwnedBy(state.owner, owner)) {
    throw new SyncError(403, 'not_owner', 'You do not own this church')
  }
}
