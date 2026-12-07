import type {
  MeshMessage,
  MeshPeer,
  PeerClaims,
  PeerMessage,
  WireMessage,
} from './types'

/** What the mesh does with a message a verified peer sent. */
export interface MeshRoute {
  /** For this device's live-sync service, from whom (null: dropped). */
  deliver: { message: MeshMessage; from: MeshPeer } | null
  /** For every other peer (the church PC, as the star's hub). */
  relay: WireMessage | null
}

export const peerOf = ({
  peerId,
  isServer,
  canControl,
}: MeshPeer): MeshPeer => ({
  peerId,
  isServer,
  canControl,
})

/**
 * A live state or a change notice only from the church PC or a peer whose
 * user may change what the church shows: a viewer's device has neither to
 * tell (the backend's stream still tells every device of every write).
 */
const allowed = (from: MeshPeer) => from.isServer || from.canControl

const DROPPED: MeshRoute = { deliver: null, relay: null }

/**
 * Where a message from a verified peer goes: to this device unless its
 * sender may not send it; a relayed one only when the PC (a verified
 * `isServer` peer) relayed it, judged by the sender the PC verified; and,
 * on the PC (`isHub`), on to every other peer, never relayed twice.
 */
export function routeMeshMessage(
  message: PeerMessage,
  sender: PeerClaims,
  isHub: boolean,
): MeshRoute {
  if (message.type === 'relay') {
    if (!sender.isServer || isHub) return DROPPED
    const { from, message: inner } = message
    return allowed(from)
      ? { deliver: { message: inner, from }, relay: null }
      : DROPPED
  }
  const from = peerOf(sender)
  if (!allowed(from)) return DROPPED
  return {
    deliver: { message, from },
    relay: isHub ? { type: 'relay', from, message } : null,
  }
}
