import type { MeshPeerRecord, PeerInfo } from './types'

/** A mesh peer as the other peers see it: never its device. */
export const publicPeer = ({ peerId, isServer, canControl }: MeshPeerRecord | PeerInfo): PeerInfo => ({
  peerId,
  isServer,
  canControl,
})
