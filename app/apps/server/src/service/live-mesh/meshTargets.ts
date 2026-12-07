import type { MeshPeer } from './types'

/** The backend lists at most this many peers; a mesh never connects more. */
export const MAX_MESH_PEERS = 30

/**
 * The peers `self` keeps a connection to. The church PC, when there, is the
 * hub of a star: it connects to every peer, and every other peer only to
 * it (it relays between them). Without it, every peer connects to every
 * other (full mesh, at most 30).
 */
export function meshTargets(self: MeshPeer, peers: MeshPeer[]): MeshPeer[] {
  const others = peers.filter((peer) => peer.peerId !== self.peerId)
  if (self.isServer) return others.slice(0, MAX_MESH_PEERS)
  const pcs = others.filter((peer) => peer.isServer)
  return (pcs.length > 0 ? pcs : others).slice(0, MAX_MESH_PEERS)
}

/** Of two peers, the one with the smaller id offers (so they never both do). */
export const offersTo = (self: MeshPeer, peer: MeshPeer) =>
  self.peerId < peer.peerId
