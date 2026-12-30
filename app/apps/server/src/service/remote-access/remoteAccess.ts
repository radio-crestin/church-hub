import { answerTunnelOffer } from './answerTunnelOffer'
import { closeDevicePeers } from './devicePeers'
import { getRemoteAccessSettings } from './remoteAccessSettings'
import { startSignalingRelay } from '../signaling/startSignalingRelay'

/**
 * On a relay that can't hold the request for offers, a phone away from the
 * church waits at most this long to be answered; Church Hub's own answers
 * at once.
 */
const POLL_MS = 2000

let closeRoom: (() => Promise<void>) | null = null

/**
 * Closes this computer's room on the relay and its phones' tunnels; as the
 * server stops, so phones stop trying it at once.
 */
export async function closeRemoteAccess() {
  if (!closeRoom) return
  await closeRoom()
  closeRoom = null
  closeDevicePeers('relay')
}

/**
 * Opens or closes this computer's room on the signaling relay to match the
 * setting: while open, paired phones reach it over WebRTC from anywhere.
 */
export async function applyRemoteAccess() {
  const { enabled, secret, hostKey } = getRemoteAccessSettings()
  await closeRemoteAccess()
  if (!enabled) return
  closeRoom = startSignalingRelay({
    secret,
    hostKey,
    pollMs: POLL_MS,
    answer: answerTunnelOffer,
  })
}
