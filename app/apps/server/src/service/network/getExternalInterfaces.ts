import os from 'node:os'

import { networkAddressRank } from './networkAddressRank'

export interface NetworkInterface {
  name: string
  address: string
  family: 'IPv4' | 'IPv6'
}

/**
 * This computer's IPv4 addresses on its networks, the ones a phone on the
 * church network reaches first: a VPN's or a virtual adapter's come after
 * them, whatever order the operating system lists them in. The first is the
 * default everywhere an address is picked (defaultNetworkAddress).
 */
export function getExternalInterfaces(): NetworkInterface[] {
  return Object.entries(os.networkInterfaces())
    .flatMap(([name, addresses]) =>
      (addresses ?? [])
        .filter(({ internal, family }) => !internal && family === 'IPv4')
        .map((info) => ({ name, info, rank: networkAddressRank(name, info) })),
    )
    .sort((a, b) => a.rank - b.rank)
    .map(({ name, info }) => ({ name, address: info.address, family: 'IPv4' }))
}
