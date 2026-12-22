import { readFileSync } from 'node:fs'
import os from 'node:os'

/**
 * Loaded into a spec's server (`bun --preload`, ExtraServer's `preload`),
 * never part of the app: the computer has the network adapters written in
 * NETWORK_ADAPTERS_FILE (network-adapters.ts), read at each call, so a spec
 * plugs in a VPN or loses the network without a restart.
 */
const file = process.env.NETWORK_ADAPTERS_FILE
if (!file) {
  throw new Error('network-adapters.preload needs NETWORK_ADAPTERS_FILE')
}

os.networkInterfaces = () => JSON.parse(readFileSync(file, 'utf8'))
