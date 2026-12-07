/** An ICE server as RTCPeerConnection takes it (and the relay hands out). */
export interface IceServer {
  urls: string | string[]
  username?: string
  credential?: string
}

/**
 * Public STUN, from three operators, for when the relay doesn't say which
 * ICE servers to use (fetchIceServers): an older relay, or none reachable.
 */
export const ICE_SERVERS: IceServer[] = [
  {
    urls: [
      'stun:stun.l.google.com:19302',
      'stun:stun.cloudflare.com:3478',
      'stun:stun1.l.google.com:19302',
    ],
  },
]
