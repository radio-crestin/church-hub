import { type RTCDataChannel, RTCPeerConnection } from 'werift'

import { asciiJson } from './asciiJson'
import { channelDrained } from './channelDrained'
import { remoteAccessTarget } from './remoteAccessTarget'
import { createTunnelSession } from './tunnelSession'
import { log } from '../../utils/fileLogger'
import { createLogger } from '../../utils/logger'
import { withoutLanCandidates } from '../lan-access'
import { closeIfNeverConnected } from '../signaling/closeIfNeverConnected'
import { ICE_SERVERS, type IceServer } from '../signaling/iceServers'
import { toWeriftConfig } from '../signaling/toWeriftConfig'

const logger = {
  info: (msg: string, data?: unknown) =>
    log('remote-access', 'info', msg, data),
  warn: (msg: string, data?: unknown) =>
    log('remote-access', 'warn', msg, data),
}

/** DEBUG=true: how long each step of answering a phone takes. */
const timing = createLogger('timing:tunnel')

/** Each phone's connection, with its data channels. */
const peers = new Map<RTCPeerConnection, Set<RTCDataChannel>>()

/** ICE gathering rarely takes longer; past it the partial answer still works. */
const GATHER_MS = 2500
/** Lets the channels' close reach the phones before the connections go. */
const CLOSE_GRACE_MS = 1000
/**
 * Phones connected, or connecting, at once: more than a church uses (each
 * costs little: under 0.2% CPU and 12 kbit/s idle), so a flood of offers
 * can't take every socket of this computer.
 */
const MAX_PHONES = 40

/**
 * Answers a phone's WebRTC offer, connecting through `iceServers` (the
 * relay's): its data channel becomes a tunnel to this server
 * (createTunnelSession). Returns the SDP answer.
 */
export async function answerTunnelOffer(
  offerSdp: string,
  iceServers: IceServer[] = ICE_SERVERS,
): Promise<string> {
  if (peers.size >= MAX_PHONES) throw new Error('Too many phones connected')
  const pc = new RTCPeerConnection({
    ...toWeriftConfig(iceServers),
    bundlePolicy: 'max-bundle',
  })
  const channels = new Set<RTCDataChannel>()
  peers.set(pc, channels)

  pc.onDataChannel.subscribe((channel) => {
    channels.add(channel)
    const session = createTunnelSession(
      (text) => {
        if (channel.readyState === 'open') channel.send(asciiJson(text))
      },
      remoteAccessTarget(),
      channelDrained(channel),
    )
    logger.info('Phone connected over the tunnel')
    channel.onMessage.subscribe((data) => {
      const text =
        typeof data === 'string' ? data : Buffer.from(data).toString('utf-8')
      try {
        session.receive(text)
      } catch (error) {
        // Our phones never send one: whoever did is cut off.
        logger.warn('Unreadable tunnel message', { error: String(error) })
        channel.close()
      }
    })
    channel.stateChange.subscribe((state) => {
      if (state === 'closed') session.close()
    })
  })

  pc.connectionStateChange.subscribe((state) => {
    if (state === 'failed' || state === 'closed') {
      peers.delete(pc)
      logger.info('Phone tunnel closed', { state })
    }
  })

  closeIfNeverConnected(pc)

  const start = performance.now()
  pc.connectionStateChange.subscribe((state) => {
    if (state === 'connected') {
      timing.debug(`phone connected ${elapsed(start)} after its offer`)
    }
  })
  await pc.setRemoteDescription({
    type: 'offer',
    sdp: withoutLanCandidates(offerSdp),
  })
  await pc.setLocalDescription(await pc.createAnswer())
  if (pc.iceGatheringState !== 'complete') {
    await pc.iceGatheringStateChange.watch(
      (state) => state === 'complete',
      GATHER_MS,
    )
  }
  timing.debug(`answer and ICE gathering: ${elapsed(start)}`)
  const answer = pc.localDescription
  if (!answer) throw new Error('No local description for the phone tunnel')
  return answer.sdp
}

const elapsed = (start: number) => `${Math.round(performance.now() - start)} ms`

/**
 * Disconnects every phone (remote access turned off). Closing its channels
 * first tells the phone at once; the connection alone would only time out.
 */
export function closeTunnels() {
  for (const [pc, channels] of peers) {
    for (const channel of channels) channel.close()
    setTimeout(() => void pc.close(), CLOSE_GRACE_MS)
  }
  peers.clear()
}
