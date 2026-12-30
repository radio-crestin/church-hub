import { randomBytes } from 'node:crypto'
import { createSocket, type Socket } from 'node:dgram'

import { buildStun } from './stun/buildStun'
import {
  STUN_BINDING_REQUEST,
  STUN_BINDING_SUCCESS,
  STUN_ICE_CONTROLLING,
  STUN_PRIORITY,
  STUN_USE_CANDIDATE,
  STUN_USERNAME,
  STUN_XOR_MAPPED_ADDRESS,
} from './stun/constants'
import { readStun } from './stun/readStun'
import { xorMappedAddress } from './stun/xorMappedAddress'
import { openDevicePeer } from '../remote-access/devicePeers'

const LOOPBACK = '127.0.0.1'
/** werift gives a connection up after 30 s with no check answered. */
const CHECK_EVERY_MS = 2500

/** A device's connection behind the front's one port. */
export interface LinkPeer {
  /** A datagram of the device's (DTLS): on to its connection. */
  receive(packet: Buffer): void
  close(): void
  /** The device proved it can encrypt: the connection is up. */
  onConnected(listener: () => void): void
  onClosed(listener: () => void): void
}

const bind = (socket: Socket) =>
  new Promise<number>((resolve, reject) => {
    socket.once('error', reject)
    socket.bind(0, LOOPBACK, () => resolve(socket.address().port))
  })

/** The offer a device would have sent, for the front standing in its place. */
const offerOf = (port: number, ufrag: string, pwd: string) =>
  [
    'v=0',
    `o=- 1 1 IN IP4 ${LOOPBACK}`,
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    `c=IN IP4 ${LOOPBACK}`,
    `a=candidate:1 1 udp 2130706431 ${LOOPBACK} ${port} typ host`,
    `a=ice-ufrag:${ufrag}`,
    `a=ice-pwd:${pwd}`,
    // Not checked: who the device is, its sign-in says, inside the link.
    `a=fingerprint:sha-256 ${Array(32).fill('00').join(':')}`,
    'a=setup:active',
    'a=mid:0',
    'a=sctp-port:5000',
    'a=max-message-size:262144',
    '',
  ].join('\r\n')

/** The answer's parts the front needs to reach the connection. */
function readAnswer(sdp: string) {
  const port = [...sdp.matchAll(/a=candidate:\S+ 1 udp \d+ (\S+) (\d+) /gi)]
    .filter(([, address]) => address === LOOPBACK)
    .map(([, , candidatePort]) => Number(candidatePort))[0]
  const ufrag = /a=ice-ufrag:(\S+)/.exec(sdp)?.[1]
  const pwd = /a=ice-pwd:(\S+)/.exec(sdp)?.[1]
  if (!port || !ufrag || !pwd) throw new Error('No loopback way to the link')
  return { port, ufrag, pwd }
}

/**
 * A device's connection (werift), on loopback behind the front: the front
 * takes the device's part in ICE, which a device that was never introduced
 * can't, and passes its datagrams on. The encryption is between the device
 * and werift: the front only carries it.
 */
export async function openLinkPeer(
  sendToDevice: (packet: Buffer) => void,
): Promise<LinkPeer> {
  const socket = createSocket('udp4')
  const ufrag = randomBytes(6).toString('hex')
  const pwd = randomBytes(16).toString('hex')
  const port = await bind(socket)
  const pc = await openDevicePeer('direct', {
    iceServers: [],
    iceUseIpv6: false,
    iceAdditionalHostAddresses: [LOOPBACK],
  }).catch((error) => {
    socket.close()
    throw error
  })
  await pc.setRemoteDescription({
    type: 'offer',
    sdp: offerOf(port, ufrag, pwd),
  })
  await pc.setLocalDescription(await pc.createAnswer())
  const link = readAnswer(pc.localDescription?.sdp ?? '')

  const priority = Buffer.alloc(4)
  priority.writeUInt32BE(1_853_824_767)
  const tieBreaker = randomBytes(8)
  const check = () =>
    socket.send(
      buildStun(
        STUN_BINDING_REQUEST,
        randomBytes(12),
        [
          [STUN_USERNAME, Buffer.from(`${link.ufrag}:${ufrag}`)],
          [STUN_PRIORITY, priority],
          [STUN_ICE_CONTROLLING, tieBreaker],
          [STUN_USE_CANDIDATE, Buffer.alloc(0)],
        ],
        link.pwd,
      ),
      link.port,
      LOOPBACK,
    )
  const checks = setInterval(check, CHECK_EVERY_MS)
  check()

  socket.on('message', (packet, from) => {
    const stun = readStun(packet)
    if (!stun) return sendToDevice(packet)
    if (stun.type !== STUN_BINDING_REQUEST) return
    const mapped = xorMappedAddress(from.address, from.port)
    socket.send(
      buildStun(
        STUN_BINDING_SUCCESS,
        stun.transactionId,
        [[STUN_XOR_MAPPED_ADDRESS, mapped]],
        pwd,
      ),
      from.port,
      from.address,
    )
  })

  const connected: Array<() => void> = []
  const closed: Array<() => void> = []
  let open = true
  pc.connectionStateChange.subscribe((state) => {
    if (state === 'connected') for (const listener of connected) listener()
    if (!open || (state !== 'closed' && state !== 'failed')) return
    open = false
    clearInterval(checks)
    socket.close()
    for (const listener of closed) listener()
  })
  return {
    receive: (packet) => {
      if (open) socket.send(packet, link.port, LOOPBACK)
    },
    close: () => void pc.close(),
    onConnected: (listener) => connected.push(listener),
    onClosed: (listener) => closed.push(listener),
  }
}
