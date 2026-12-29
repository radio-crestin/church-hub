import { channelDrained } from '~/features/remote-access/tunnel/channelDrained'
import { channelOpen } from '~/features/remote-access/tunnel/channelOpen'
import { closeWhenStalled } from '~/features/remote-access/tunnel/closeWhenStalled'
import {
  createTunnel,
  type Tunnel,
} from '~/features/remote-access/tunnel/createTunnel'
import type { DirectLink } from '../types'

/** On the same network the computer answers well within this. */
const CONNECT_MS = 8000

/** Host candidates before any other (RFC 8445), the likeliest address first. */
const priorityOf = (index: number) => 2_130_706_431 - index * 256

/**
 * The answer the computer would send, written here from what is known of it:
 * nobody has to introduce the two. Its certificate's fingerprint is what the
 * browser holds it to, so another computer at that address never connects.
 */
function answerOf(link: DirectLink, mid: string): string {
  return [
    'v=0',
    'o=- 1 1 IN IP4 0.0.0.0',
    's=-',
    't=0 0',
    'a=ice-lite',
    `a=group:BUNDLE ${mid}`,
    `m=application ${link.port} UDP/DTLS/SCTP webrtc-datachannel`,
    'c=IN IP4 0.0.0.0',
    ...link.addresses.map(
      (address, index) =>
        `a=candidate:${index + 1} 1 udp ${priorityOf(index)} ${address} ${link.port} typ host`,
    ),
    'a=end-of-candidates',
    `a=ice-ufrag:${link.ufrag}`,
    `a=ice-pwd:${link.pwd}`,
    `a=fingerprint:sha-256 ${link.fingerprint}`,
    'a=setup:active',
    `a=mid:${mid}`,
    'a=sctp-port:5000',
    'a=max-message-size:262144',
    '',
  ].join('\r\n')
}

/**
 * Connects to the church computer on this network, encrypted, with no relay,
 * internet or name to look up; throws when it isn't there or isn't the one
 * whose certificate `link` names.
 */
export async function openDirectTunnel(link: DirectLink): Promise<Tunnel> {
  const pc = new RTCPeerConnection()
  const channel = pc.createDataChannel('church-hub')
  try {
    const offer = await pc.createOffer()
    await pc.setLocalDescription(offer)
    const mid = /^a=mid:(\S+)/m.exec(offer.sdp ?? '')?.[1] ?? '0'
    await pc.setRemoteDescription({ type: 'answer', sdp: answerOf(link, mid) })
    await channelOpen(channel, CONNECT_MS)
  } catch (error) {
    pc.close()
    throw error
  }
  const tunnel = createTunnel(channel, channelDrained(channel))
  tunnel.onClose(() => pc.close())
  closeWhenStalled(pc, tunnel)
  return tunnel
}
