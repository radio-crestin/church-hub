import type { ChannelNames, RoutingSnapshot } from './types'
import { xairAddress } from './xairAddresses'

/** The channels' names from a snapshot; unnamed ones are left out. */
export function xairNamesOf(snapshot: RoutingSnapshot): ChannelNames {
  const names: ChannelNames = {}
  for (let channel = 1; channel <= 16; channel++) {
    const name = snapshot.values[xairAddress.name(channel)]
    if (name !== undefined && name !== '') names[channel] = String(name)
  }
  return names
}
