/**
 * Public STUN, from three operators, for when the relay doesn't say which
 * ICE servers to use (fetchIceServers): an older relay, or none reachable.
 */
export const ICE_SERVERS: RTCIceServer[] = [
  {
    urls: [
      'stun:stun.l.google.com:19302',
      'stun:stun.cloudflare.com:3478',
      'stun:stun1.l.google.com:19302',
    ],
  },
]
