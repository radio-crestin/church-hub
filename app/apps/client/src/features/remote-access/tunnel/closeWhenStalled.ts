import type { Tunnel } from './createTunnel'

/** How long a dropped connection may take to come back by itself. */
const DISCONNECTED_MS = 5000

/**
 * A computer switched off or gone from the network closes nothing: the
 * connection goes "disconnected", then "failed" only after many seconds.
 * A short drop (a Wi-Fi roam) recovers on its own within DISCONNECTED_MS;
 * past it, or on "failed", the tunnel closes and its owner reconnects.
 */
export function closeWhenStalled(pc: RTCPeerConnection, tunnel: Tunnel) {
  let stalled: ReturnType<typeof setTimeout> | undefined
  pc.addEventListener('connectionstatechange', () => {
    clearTimeout(stalled)
    if (pc.connectionState === 'failed') tunnel.close()
    if (pc.connectionState !== 'disconnected') return
    stalled = setTimeout(() => {
      if (pc.connectionState === 'disconnected') tunnel.close()
    }, DISCONNECTED_MS)
  })
}
