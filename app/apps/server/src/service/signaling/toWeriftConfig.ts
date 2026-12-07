import type { RTCIceServer } from 'werift'

import type { IceServer } from './iceServers'

/**
 * werift's ICE settings for `servers`: the first STUN URL only (werift asks
 * just one, and takes `urls` as a single string), and never TURN. werift
 * supports one TURN server, without TLS, and an unreachable one throws an
 * unhandled connection error that would take this server down. The devices
 * (browsers) use the relay's TURN server instead: one side relayed is
 * enough for the two to connect.
 */
export function toWeriftConfig(servers: IceServer[]) {
  const stun = servers
    .flatMap((server) => [server.urls].flat())
    .find((url) => url.startsWith('stun:'))
  const iceServers: RTCIceServer[] = stun ? [{ urls: stun }] : []
  return { iceServers }
}
