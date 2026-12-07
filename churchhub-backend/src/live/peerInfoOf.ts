import { ALL_PERMISSIONS, loadPermissions } from '../sync/loadPermissions'
import type { ChurchState } from '../sync/state/ChurchState'
import type { SyncCaller } from '../sync/types'
import { LIVE_CONTROL_PERMISSION } from './constants'
import type { PeerInfo } from './types'

/** The caller's stream `peerId` as a mesh peer, with what its user may do now. */
export function peerInfoOf(state: ChurchState, who: SyncCaller, peerId: string): PeerInfo {
  const granted = loadPermissions(state, who)
  return {
    peerId,
    deviceId: who.deviceId,
    userId: who.userId,
    isServer: who.isServer,
    canControl: granted === ALL_PERMISSIONS || !!granted?.has(LIVE_CONTROL_PERMISSION),
  }
}
