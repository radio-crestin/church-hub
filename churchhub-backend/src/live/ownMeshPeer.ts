import { SyncError } from '../sync/SyncError'
import type { SyncCaller } from '../sync/types'
import type { LiveRegistry, MeshPeerRecord } from './types'

/** The mesh peer `peerId`, when the caller's own device opened it; else 403. */
export function ownMeshPeer(registry: LiveRegistry, who: SyncCaller, peerId: unknown): MeshPeerRecord {
  const peer = typeof peerId === 'string' ? registry.meshPeer(who.churchId, peerId) : null
  if (peer?.deviceId !== who.deviceId) {
    throw new SyncError(403, 'forbidden', 'Not a mesh stream of this device')
  }
  return peer
}
