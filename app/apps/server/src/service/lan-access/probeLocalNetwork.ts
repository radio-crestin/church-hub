import { createSocket } from 'node:dgram'
import { networkInterfaces } from 'node:os'

import { createLogger } from '../../utils/logger'

const logger = createLogger('lan-access')

/** The discard port: nothing answers, nothing is started on the far side. */
const DISCARD_PORT = 9
const PROBE_MS = 1000

/** Each network's broadcast address (address | ~netmask), IPv4 only. */
function broadcastAddresses(): string[] {
  return Object.values(networkInterfaces())
    .flat()
    .filter((iface) => iface && !iface.internal && iface.family === 'IPv4')
    .map((iface) => {
      const address = iface!.address.split('.').map(Number)
      const mask = iface!.netmask.split('.').map(Number)
      return address
        .map((part, i) => (part | (~(mask[i] ?? 255) & 255)) >>> 0)
        .join('.')
    })
}

/**
 * One empty datagram to each network's broadcast address. On macOS this is
 * what makes the system ask "find devices on your local network" the first
 * time, and what it refuses (EHOSTUNREACH) while that is not allowed: true
 * when it went out on every network (or there is none).
 */
export async function probeLocalNetwork(): Promise<boolean> {
  try {
    const targets = broadcastAddresses()
    return targets.length === 0 || (await sendToEach(targets))
  } catch (error) {
    logger.warning(`LAN probe not sent: ${error}`)
    return true
  }
}

async function sendToEach(targets: string[]): Promise<boolean> {
  const socket = createSocket('udp4')
  try {
    await new Promise<void>((resolve, reject) => {
      socket.once('error', reject)
      socket.bind(0, () => {
        socket.off('error', reject)
        resolve()
      })
    })
    socket.setBroadcast(true)
    const sent = await Promise.all(
      targets.map(
        (target) =>
          new Promise<boolean>((resolve) => {
            const timer = setTimeout(() => resolve(true), PROBE_MS)
            socket.send(Buffer.alloc(1), DISCARD_PORT, target, (error) => {
              clearTimeout(timer)
              if (error) logger.info(`LAN probe to ${target}: ${error.message}`)
              resolve(!error)
            })
          }),
      ),
    )
    return sent.every(Boolean)
  } finally {
    socket.close()
  }
}
