import { isOnAir } from '../../../after-update'
import { unreadNames } from '../../unknown-fields/knownNames'
import type { CloudIdentity } from '../cloudIdentityStore'

/**
 * After an update that reads more of the church than the version before it:
 * `now`, the next round reads the whole church again; `later`, a service
 * runs, and until it ends nothing is sent either, as a row edited here may
 * lack what the older version skipped. `no`: nothing was skipped.
 */
export function readAgain(identity: CloudIdentity): 'no' | 'now' | 'later' {
  if (identity.seq === 0 || unreadNames('cloud').size === 0) return 'no'
  return isOnAir() ? 'later' : 'now'
}
