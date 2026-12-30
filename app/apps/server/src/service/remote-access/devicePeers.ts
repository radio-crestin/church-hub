import { type PeerConfig, type RTCDataChannel, RTCPeerConnection } from 'werift'

import { openDeviceLink } from './openDeviceLink'
import { remoteAccessTarget } from './remoteAccessTarget'
import { createTunnelSession } from './tunnelSession'
import { log } from '../../utils/fileLogger'
import { dtlsKeys } from '../direct-link/linkIdentity'
import { closeWhenGone } from '../signaling/closeWhenGone'

/** How a device came: introduced by the relay, or by itself on the network. */
export type DeviceWay = 'relay' | 'direct'

interface DevicePeer {
  way: DeviceWay
  channels: Set<RTCDataChannel>
}

/** Each device's connection, with its data channels. */
const peers = new Map<RTCPeerConnection, DevicePeer>()

/** Lets the channels' close reach the devices before the connections go. */
const CLOSE_GRACE_MS = 1000
/**
 * Devices connected, or connecting, at once, by the way they came: more than
 * a church uses (each costs little: under 0.2% CPU and 12 kbit/s idle), so a
 * flood of offers can't take every socket of this computer, nor one way's
 * flood the other's places.
 */
const MAX_DEVICES: Record<DeviceWay, number> = { relay: 40, direct: 80 }

const logger = {
  info: (msg: string, data?: unknown) =>
    log('remote-access', 'info', msg, data),
  warn: (msg: string, data?: unknown) =>
    log('remote-access', 'warn', msg, data),
}

const devicesBy = (way: DeviceWay) =>
  [...peers.values()].filter((peer) => peer.way === way).length

/** Its data channel becomes a tunnel to this server (createTunnelSession). */
function serveChannel(pc: RTCPeerConnection, channel: RTCDataChannel) {
  const session = createTunnelSession(
    openDeviceLink(channel, () => void pc.close()),
    remoteAccessTarget(),
  )
  logger.info('Device connected over the encrypted link')
  channel.onMessage.subscribe((data) => {
    const text =
      typeof data === 'string' ? data : Buffer.from(data).toString('utf-8')
    try {
      session.receive(text)
    } catch (error) {
      // Our devices never send one: whoever did is cut off.
      logger.warn('Unreadable tunnel message', { error: String(error) })
      channel.close()
    }
  })
  channel.stateChange.subscribe((state) => {
    if (state === 'closed') session.close()
  })
}

/**
 * This computer's end of a device's encrypted connection, with the
 * certificate every device knows it by. Throws when too many came that way.
 */
export async function openDevicePeer(
  way: DeviceWay,
  config: Partial<PeerConfig>,
): Promise<RTCPeerConnection> {
  const keys = await dtlsKeys()
  if (devicesBy(way) >= MAX_DEVICES[way]) {
    throw new Error('Too many devices connected')
  }
  const pc = new RTCPeerConnection({
    ...config,
    bundlePolicy: 'max-bundle',
    dtls: { keys },
  })
  const channels = new Set<RTCDataChannel>()
  peers.set(pc, { way, channels })
  pc.onDataChannel.subscribe((channel) => {
    // Ours open one, on which what waits for the device is counted: another
    // is never answered.
    if (channels.size > 0) return
    channels.add(channel)
    serveChannel(pc, channel)
  })
  pc.connectionStateChange.subscribe((state) => {
    if (state === 'failed' || state === 'closed') {
      peers.delete(pc)
      logger.info('Encrypted link closed', { state })
    }
  })
  closeWhenGone(pc)
  return pc
}

/**
 * Disconnects every device that came this way (remote access turned off).
 * Closing its channels first tells the device at once; the connection alone
 * would only time out.
 */
export function closeDevicePeers(way: DeviceWay) {
  for (const [pc, peer] of peers) {
    if (peer.way !== way) continue
    for (const channel of peer.channels) channel.close()
    setTimeout(() => void pc.close(), CLOSE_GRACE_MS)
    peers.delete(pc)
  }
}
