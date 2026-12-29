import dgram from 'node:dgram'
import { networkInterfaces } from 'node:os'
import {
  decodeOscMessage,
  encodeOscMessage,
  WING_NATIVE_PORT,
  WING_PORT,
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

/** What a WING is asked, and how it says its model. */
const WING_PROBE = Buffer.from('WING?')
const WING_MODELS: Record<string, string> = {
  'ngc-full': 'WING',
  'wing-compact': 'WING Compact',
  'wing-rack': 'WING Rack',
}
/** A WING answers "WING?" on the port below its OSC one. */
const WING_PORT_STEP = WING_PORT - WING_NATIVE_PORT

/** A WING's "WING,<ip>,<name>,<model>,<serial>,<firmware>", or null for anything else. */
function wingOf(
  buffer: Buffer,
  from: { address: string; port: number },
): DiscoveredConsole | null {
  const [head, , name = '', model = '', , firmware = ''] = buffer
    .toString('latin1')
    .replace(/\0+$/, '')
    .split(',')
  if (head !== 'WING') return null
  return {
    kind: 'wing',
    host: from.address,
    port: from.port + WING_PORT_STEP,
    name,
    model: WING_MODELS[model.toLowerCase()] ?? model,
    firmware,
  }
}

/** X Air models answer as XR12/16/18, MR12/18 or X18; every other model is an X32 or M32. */
function kindOf(model: string): 'x32' | 'xair' {
  return /^(XR|MR|X18)/i.test(model) ? 'xair' : 'x32'
}

/**
 * Finds consoles by asking `/xinfo` on the OSC ports (X32 10023, X Air
 * 10024) and `WING?` on a WING's: every network's broadcast address, or only
 * `host` when given (and only `port` when given). Answers for 1.5 s.
 */
export async function discoverConsoles(
  options: { host?: string; port?: number } = {},
): Promise<DiscoveredConsole[]> {
  const hosts = options.host ? [options.host] : broadcastAddresses()
  const ports = options.port ? [options.port] : [X32_PORT, XAIR_PORT]
  const socket = dgram.createSocket('udp4')
  const found = new Map<string, DiscoveredConsole>()
  socket.on('message', (buffer, from) => {
    const wing = wingOf(buffer, from)
    if (wing) {
      found.set(`${wing.host}:${wing.port}`, wing)
      return
    }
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
  const xinfo = encodeOscMessage('/xinfo', [])
  const probes = [
    ...ports.map((port) => ({ probe: xinfo, port })),
    {
      probe: WING_PROBE,
      port: options.port ? options.port - WING_PORT_STEP : WING_NATIVE_PORT,
    },
  ]
  for (const host of hosts) {
    for (const { probe, port } of probes) {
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
