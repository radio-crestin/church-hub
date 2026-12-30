import { createSocket, type RemoteInfo, type Socket } from 'node:dgram'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import type { Page } from '@playwright/test'

import { lanBaseUrl } from './lan-address'

const LOOPBACK = '127.0.0.1'
/** What a weak Wi-Fi holds for a device before it loses packets. */
const HELD_BYTES = 32 * 1024

/** The church's network as one device has it, over which it calls the computer (UDP). */
export interface LinkNetwork {
  /** Out of reach: everything is lost, both ways, and nobody is told. */
  isCut: boolean
  /** A weak Wi-Fi: what reaches the device in a second; null: all of it. */
  bytesPerSecond: number | null
  /** The port a device calls instead of the direct link's. */
  port: number
  close(): void
}

async function openSocket(): Promise<Socket> {
  const socket = createSocket('udp4')
  // Windows says so when the other end has just closed: that packet is lost.
  socket.on('error', () => {})
  socket.bind(0, LOOPBACK)
  await once(socket, 'listening')
  return socket
}

/** A network before the computer's direct link, which a test can cut or slow down. */
export async function openNetwork(linkPort: number): Promise<LinkNetwork> {
  const front = await openSocket()
  /** A way to the computer for each port the device calls from. */
  const backs = new Map<number, Promise<Socket>>()
  /** When the weak Wi-Fi is done with what it holds. */
  let freeAt = 0
  const network: LinkNetwork = {
    isCut: false,
    bytesPerSecond: null,
    port: (front.address() as AddressInfo).port,
    close: () => {
      network.isCut = true
      front.close()
      for (const back of backs.values()) void back.then((s) => s.close())
    },
  }
  const deliver = (packet: Buffer, device: RemoteInfo) => {
    if (!network.isCut) front.send(packet, device.port, device.address)
  }
  const toDevice = (packet: Buffer, device: RemoteInfo) => {
    const rate = network.bytesPerSecond
    if (rate === null) return deliver(packet, device)
    const now = Date.now()
    freeAt = Math.max(freeAt, now)
    if (((freeAt - now) / 1000) * rate > HELD_BYTES) return
    freeAt += (packet.length / rate) * 1000
    setTimeout(() => deliver(packet, device), freeAt - now)
  }
  const backOf = (device: RemoteInfo) => {
    let back = backs.get(device.port)
    if (!back) {
      back = openSocket().then((socket) =>
        socket.on('message', (packet) => toDevice(packet, device)),
      )
      backs.set(device.port, back)
    }
    return back
  }
  front.on('message', (packet, device) => {
    void backOf(device).then((back) => {
      if (!network.isCut) back.send(packet, linkPort, LOOPBACK)
    })
  })

  return network
}

/** Puts a network between `page` and the computer: the page is told to call the network's own port. */
export async function acrossNetwork(
  page: Page,
  linkPort: number,
): Promise<LinkNetwork> {
  const network = await openNetwork(linkPort)
  const { port } = network
  await page.route(`${lanBaseUrl()}/api/direct-link`, async (route) => {
    const door = await fetch(`http://${LOOPBACK}:${linkPort}/api/direct-link`)
    const { data } = (await door.json()) as { data: { link: object } }
    await route.fulfill({
      json: { data: { ...data, link: { ...data.link, port } } },
    })
  })
  return network
}
