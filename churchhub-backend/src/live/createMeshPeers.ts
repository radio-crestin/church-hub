import { LIVE_MAX_MESH_PEERS } from './constants'
import type { PeerInfo } from './types'

/** Each church's mesh peers in this process, in the order they joined. */
export function createMeshPeers() {
  const churches = new Map<string, Map<string, PeerInfo>>()
  return {
    /** Adds the peer, or false when the church has as many as it takes. */
    add(churchId: string, peer: PeerInfo): boolean {
      const peers = churches.get(churchId) ?? new Map<string, PeerInfo>()
      if (peers.size >= LIVE_MAX_MESH_PEERS) return false
      peers.set(peer.peerId, peer)
      churches.set(churchId, peers)
      return true
    },
    remove(churchId: string, peerId: string): void {
      const peers = churches.get(churchId)
      peers?.delete(peerId)
      if (peers?.size === 0) churches.delete(churchId)
    },
    find(churchId: string, peerId: string): PeerInfo | null {
      return churches.get(churchId)?.get(peerId) ?? null
    },
    /** The most recent first (never more than the cap, so the PC is always among them). */
    list(churchId: string): PeerInfo[] {
      return [...(churches.get(churchId)?.values() ?? [])].reverse()
    },
  }
}
