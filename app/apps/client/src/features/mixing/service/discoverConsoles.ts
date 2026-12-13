import { mixingRequest } from './mixingRequest'
import type { DiscoveredConsole } from '../types'

/** Consoles that answer on this computer's networks, or at `host` only. */
export function discoverConsoles(
  address: { host?: string; port?: number } = {},
): Promise<DiscoveredConsole[]> {
  return mixingRequest<DiscoveredConsole[]>('discover', address)
}
