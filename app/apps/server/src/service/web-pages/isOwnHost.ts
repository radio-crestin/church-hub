import os from 'node:os'

import { isLoopbackHostname } from '../../middleware/origins'

/** An IPv4 address written as an IPv6 one, as URLs normalize it: [::ffff:7f00:1]. */
function mappedIpv4(host: string): string | null {
  const match = host.match(/^\[?::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})\]?$/i)
  if (!match) return null
  const [high, low] = [match[1], match[2]].map((part) =>
    Number.parseInt(part as string, 16),
  ) as [number, number]
  return [high >> 8, high & 255, low >> 8, low & 255].join('.')
}

/** Every address of this computer, on each of its networks. */
export function ownAddresses(): string[] {
  return Object.values(os.networkInterfaces())
    .flatMap((addresses) => addresses ?? [])
    .map(({ address }) => address.split('%')[0]?.toLowerCase() ?? '')
}

/**
 * Whether a URL's hostname is this computer. Church Hub trusts the pages it
 * serves here, and other programs' pages here are nobody's but its owner's:
 * a web page on the screens may be neither.
 */
export function isOwnHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  if (isLoopbackHostname(host) || host.endsWith('.localhost')) return true
  const address = mappedIpv4(host) ?? host.replace(/^\[|\]$/g, '')
  if (isLoopbackHostname(address) || address === '::1') return true
  if (address === '::' || address.startsWith('0.')) return true
  const name = os.hostname().toLowerCase().split('.')[0]
  if (host === name || host === `${name}.local` || host === `${name}.lan`) {
    return true
  }
  return ownAddresses().includes(address)
}
