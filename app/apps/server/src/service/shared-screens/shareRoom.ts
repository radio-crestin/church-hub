import { answerViewerOffer, endDirectViewers } from './directViewers'
import { hostedRoomId, hostKeyFor } from '../signaling/hostedRoom'
import { getSignalingBaseUrl } from '../signaling/signalingBaseUrl'
import { startSignalingRelay } from '../signaling/startSignalingRelay'

const HOST_KEY_NAME = 'shared_screens_host_key'
/**
 * How often the PC takes viewers' offers where the relay can't hold the
 * request (the relay serves them meanwhile); the church's own relay hands
 * each over at once.
 */
const POLL_MS = 2000

let closeRoom: (() => Promise<void>) | null = null

/**
 * This PC's room for shared screens' direct viewers: in every snapshot (and
 * in long links, `p`), so a viewer near the church reaches the PC itself
 * over WebRTC.
 */
export const shareRoomId = () => hostedRoomId(hostKeyFor(HOST_KEY_NAME))

/** Whether the room is open (a screen is shared). */
export const isShareRoomOpen = () => closeRoom !== null

/**
 * Keeps the room open while any screen is shared, on this PC's own relay
 * only (the links name it); closes it, and lets the direct viewers go,
 * once none is.
 */
export function syncShareRoom(anyShared: boolean): void {
  if (anyShared && !closeRoom) {
    closeRoom = startSignalingRelay({
      secret: shareRoomId(),
      hostKey: hostKeyFor(HOST_KEY_NAME),
      pollMs: POLL_MS,
      answer: answerViewerOffer,
      relays: [getSignalingBaseUrl()],
    })
  } else if (!anyShared && closeRoom) {
    void closeRoom()
    closeRoom = null
    endDirectViewers(null, 'revoked')
  }
}
