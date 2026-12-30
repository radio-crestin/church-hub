import type { RTCPeerConnection } from 'werift'

/**
 * A device's connection that hasn't connected by then never will (it left,
 * or no path between the two works).
 */
const CONNECT_TIMEOUT_MS = 30_000
/**
 * A connected device is asked every five seconds whether it is still there.
 * Werift says `disconnected` about ten seconds after its last answer; one
 * that is back within this goes on as if nothing happened. In all it is the
 * half minute after which a browser gives the computer up too (RFC 7675).
 */
const SILENT_MS = 20_000

/**
 * Closes `pc` once its device is gone, so neither its places here nor what
 * is sent to it pile up: it never connected, or it answers nothing any more
 * (its Wi-Fi lost, its battery empty). Nobody tells the computer of either.
 */
export function closeWhenGone(pc: RTCPeerConnection) {
  const close = () => void pc.close()
  const connecting = setTimeout(close, CONNECT_TIMEOUT_MS)
  let silent: ReturnType<typeof setTimeout> | undefined
  pc.connectionStateChange.subscribe((state) => {
    if (state === 'connected' || state === 'closed') clearTimeout(connecting)
    if (state === 'closed') clearTimeout(silent)
  })
  // Werift's `connectionState` never says it.
  pc.iceConnectionStateChange.subscribe((state) => {
    clearTimeout(silent)
    if (state === 'disconnected') silent = setTimeout(close, SILENT_MS)
  })
}
