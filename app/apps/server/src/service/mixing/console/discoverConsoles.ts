import dgram from 'node:dgram'
import { networkInterfaces } from 'node:os'
import {
  decodeOscMessage,
  encodeOscMessage,
  X32_PORT,
  XAIR_PORT,
} from '@church-hub/mixer-osc'

import { mixingLogger } from '../logger'
import type { ConsoleAddress, ConsoleIdentity } from '../types'

export type DiscoveredConsole = ConsoleAddress & ConsoleIdentity

const LISTEN_MS = 1500

/** The broadcast address of every IPv4 network this computer is on, and the global one. */
function broadcastAddresses(): string[] {
  const found = new Set(['255.255.255.255'])
  for (const nets of Object.values(networkInterfaces())) {
    for (const net of nets ?? []) {
      if (net.family !== 'IPv4' || net.internal) continue
      const ip = net.address.split('.').map(Number)
      const mask = net.netmask.split('.').map(Number)
      found.add(
        ip.map((part, i) => (part | (~(mask[i] ?? 0) & 255)) & 255).join('.'),
      )
    }
  }
  return [...found]
}

/** X Air models answer as XR12/16/18, MR12/18 or X18; every other model is an X32 or M32. */
function kindOf(model: string): 'x32' | 'xair' {
  return /^(XR|MR|X18)/i.test(model) ? 'xair' : 'x32'
}

/**
 * Finds consoles by asking `/xinfo` on the OSC ports (X32 10023, X Air
 * 10024): every network's broadcast address, or only `host` when given (and
 * only `port` when given). Answers for 1.5 s.
 */
export async function discoverConsoles(
  options: { host?: string; port?: number } = {},
): Promise<DiscoveredConsole[]> {
  const hosts = options.host ? [options.host] : broadcastAddresses()
  const ports = options.port ? [options.port] : [X32_PORT, XAIR_PORT]
  const socket = dgram.createSocket('udp4')
  const found = new Map<string, DiscoveredConsole>()
  socket.on('message', (buffer, from) => {
    const reply = decodeOscMessage(buffer)
    if (reply?.address !== '/xinfo' || reply.args.length < 4) return
    const [, name, model, firmware] = reply.args.map(String)
    found.set(`${from.address}:${from.port}`, {
      kind: kindOf(model ?? ''),
      host: from.address,
      port: from.port,
      name: name ?? '',
      model: model ?? '',
      firmware: firmware ?? '',
    })
  })
  socket.on('error', (error) =>
    mixingLogger.warn('Mixer discovery socket error', { error: error.message }),
  )
  await new Promise<void>((resolve) => socket.bind(0, resolve))
  socket.setBroadcast(!options.host)
  const probe = encodeOscMessage('/xinfo', [])
  for (const host of hosts) {
    for (const port of ports) {
      socket.send(probe, port, host, (error) => {
        if (error)
          mixingLogger.debug('Mixer probe not sent', {
            host,
            port,
            error: error.message,
          })
      })
    }
  }
  await new Promise((resolve) => setTimeout(resolve, LISTEN_MS))
  socket.close()
  mixingLogger.info('Mixer discovery', { hosts, found: found.size })
  return [...found.values()]
}
