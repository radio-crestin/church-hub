import { createSocket, type RemoteInfo } from 'node:dgram'

import { type LinkIdentity, linkIdentity } from './linkIdentity'
import { type LinkPeer, openLinkPeer } from './linkPeer'
import { buildStun } from './stun/buildStun'
import {
  STUN_BINDING_REQUEST,
  STUN_BINDING_SUCCESS,
  STUN_USE_CANDIDATE,
  STUN_USERNAME,
  STUN_XOR_MAPPED_ADDRESS,
} from './stun/constants'
import { readStun, type StunMessage } from './stun/readStun'
import { xorMappedAddress } from './stun/xorMappedAddress'
import { createLogger } from '../../utils/logger'

const logger = createLogger('direct-link')

/**
 * A connected browser says it is still there every few seconds; one silent
 * this long is gone (its page closed, its Wi-Fi off).
 */
const SILENT_MS = 30_000
/** One not connected by then was only noise, however it goes on. */
const OPENING_MS = 10_000

/**
 * Connections one address may be opening at once, so noise from one device
 * never takes everyone's places. Many phones behind one router share its
 * address: past it they wait a second for the ones before them, as a browser
 * goes on asking.
 */
const MAX_OPENING_PER_ADDRESS = 6
/**
 * Connections one address may have in all: half of everyone's places
 * (devicePeers), so no single device takes the others'.
 */
const MAX_PER_ADDRESS = 40

interface Device {
  metAt: number
  /** Its encrypted connection is up: more than noise anyone can send. */
  isOpen: boolean
  /** Where its datagrams go: the address it last chose, as phones roam. */
  address: string
  port: number
  seenAt: number
  peer: Promise<LinkPeer | null>
}

const addressOf = ({ address, port }: { address: string; port: number }) =>
  `${address}:${port}`

/** The front's port, open. */
export interface Front {
  close(): void
}

/**
 * The one UDP port a device on the church network calls this computer on,
 * with no introduction, internet or name to look up (docs/direct-link.md).
 * It answers the device's ICE checks itself (as "ICE lite") and gives each
 * device a connection of its own, told apart by the name it calls with.
 */
export async function openFront(
  hostname: string,
  port: number,
): Promise<Front> {
  const identity: LinkIdentity = await linkIdentity()
  const socket = createSocket('udp4')
  /** By the name each device's browser made up for this connection. */
  const devices = new Map<string, Device>()
  /** Which device's datagrams come from an address. */
  const callers = new Map<string, string>()

  const forget = (name: string) => {
    devices.delete(name)
    for (const [address, caller] of callers) {
      if (caller === name) callers.delete(address)
    }
  }

  const meet = (name: string, from: RemoteInfo): Device => {
    const device: Device = {
      metAt: Date.now(),
      isOpen: false,
      address: from.address,
      port: from.port,
      seenAt: Date.now(),
      peer: openLinkPeer((packet) =>
        socket.send(packet, device.port, device.address),
      ).catch((error) => {
        logger.warning(`A device couldn't connect: ${error}`)
        forget(name)
        return null
      }),
    }
    devices.set(name, device)
    void device.peer.then((peer) => {
      peer?.onConnected(() => {
        device.isOpen = true
      })
      peer?.onClosed(() => forget(name))
    })
    return device
  }

  const isFull = (address: string) => {
    const its = [...devices.values()].filter((d) => d.address === address)
    return (
      its.length >= MAX_PER_ADDRESS ||
      its.filter((d) => !d.isOpen).length >= MAX_OPENING_PER_ADDRESS
    )
  }

  const answerCheck = (check: StunMessage, from: RemoteInfo) => {
    if (check.type !== STUN_BINDING_REQUEST) return
    const username = check.attributes.get(STUN_USERNAME)?.toString() ?? ''
    const [called, name] = username.split(':')
    if (called !== identity.ufrag || !name) return
    if (!check.isSignedWith(identity.pwd)) return
    const known = devices.get(name)
    if (!known && isFull(from.address)) return
    const mapped = xorMappedAddress(from.address, from.port)
    socket.send(
      buildStun(
        STUN_BINDING_SUCCESS,
        check.transactionId,
        [[STUN_XOR_MAPPED_ADDRESS, mapped]],
        identity.pwd,
      ),
      from.port,
      from.address,
    )
    const device = known ?? meet(name, from)
    device.seenAt = Date.now()
    callers.set(addressOf(from), name)
    // The way the browser settled on, of the several it may try.
    if (check.attributes.has(STUN_USE_CANDIDATE)) {
      device.address = from.address
      device.port = from.port
    }
  }

  socket.on('message', (packet, from) => {
    const check = readStun(packet)
    if (check) return answerCheck(check, from)
    const device = devices.get(callers.get(addressOf(from)) ?? '')
    if (!device) return
    device.address = from.address
    device.port = from.port
    void device.peer.then((peer) => peer?.receive(packet))
  })
  // A device gone while it was answered (ICMP unreachable) is no failure.
  socket.on('error', (error) => logger.warning(`Direct link: ${error}`))

  const watch = setInterval(() => {
    const now = Date.now()
    for (const { metAt, seenAt, isOpen, peer } of devices.values()) {
      const isGone = isOpen
        ? now - seenAt >= SILENT_MS
        : now - metAt >= OPENING_MS
      if (!isGone) continue
      void peer.then((gone) => gone?.close())
    }
  }, OPENING_MS / 2)

  await new Promise<void>((resolve, reject) => {
    socket.once('error', reject)
    socket.bind(port, hostname, () => {
      socket.off('error', reject)
      resolve()
    })
  })
  return {
    close: () => {
      clearInterval(watch)
      socket.close()
    },
  }
}
