import type { RTCPeerConnection } from 'werift'

/**
 * A device's connection that hasn't connected by then never will (it left,
 * or no path between the two works): past it, it is closed, so offers that
 * go nowhere don't hold this computer's sockets.
 */
const CONNECT_TIMEOUT_MS = 30_000

/** Closes `pc` unless it connects within CONNECT_TIMEOUT_MS. */
export function closeIfNeverConnected(pc: RTCPeerConnection) {
  const timer = setTimeout(() => void pc.close(), CONNECT_TIMEOUT_MS)
  pc.connectionStateChange.subscribe((state) => {
    if (state === 'connected' || state === 'closed') clearTimeout(timer)
  })
}
