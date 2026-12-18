import { LIVE_MAX_MESH_PEERS } from './constants'
import type { MeshPeerRecord } from './types'

/**
 * Each church's mesh peers in this process, in the order they joined: one
 * per device, and never more than the cap, with one place always kept for
 * the church PC.
 */
export function createMeshPeers() {
  const churches = new Map<string, Map<string, MeshPeerRecord>>()
  return {
    /**
     * Adds the peer, taking off the device's earlier one (answered, for its
     * stream to close); null when the church has as many as it takes.
     */
    add(churchId: string, peer: MeshPeerRecord): MeshPeerRecord[] | null {
      const peers = churches.get(churchId) ?? new Map<string, MeshPeerRecord>()
      const replaced = [...peers.values()].filter((other) => other.deviceId === peer.deviceId)
      const browsers = [...peers.values()].filter(
        (other) => !other.isServer && other.deviceId !== peer.deviceId
      ).length
      // The PC's place is kept: the others take one fewer than the cap.
      if (!peer.isServer && browsers >= LIVE_MAX_MESH_PEERS - 1) return null
      for (const old of replaced) peers.delete(old.peerId)
      peers.set(peer.peerId, peer)
      churches.set(churchId, peers)
      return replaced
    },
    /** Takes the peer off; whether it was there. */
    remove(churchId: string, peerId: string): boolean {
      const peers = churches.get(churchId)
      const removed = peers?.delete(peerId) ?? false
      if (peers?.size === 0) churches.delete(churchId)
      return removed
    },
    find(churchId: string, peerId: string): MeshPeerRecord | null {
      return churches.get(churchId)?.get(peerId) ?? null
    },
    /** Whether the church has a peer here. */
    any(churchId: string): boolean {
      return churches.has(churchId)
    },
    /** The most recent first. */
    list(churchId: string): MeshPeerRecord[] {
      return [...(churches.get(churchId)?.values() ?? [])].reverse()
    },
  }
}
