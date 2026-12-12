import { ipv4Octets } from './ipv4Octets'
import { ipv6Hextets } from './ipv6Hextets'

const isLinkLocalV4 = (a: number, b: number) => a === 169 && b === 254

/** AWS's IPv6 instance metadata service. */
const IPV6_METADATA = 'fd00:ec2:0:0:0:0:0:254'

/**
 * Whether a webhook must never be sent to `address`: link-local addresses
 * (169.254.0.0/16, fe80::/10), where clouds serve their instance metadata,
 * in any spelling (IPv4-mapped IPv6 too). LAN and loopback stay allowed.
 */
export function isBlockedAddress(address: string): boolean {
  const v4 = ipv4Octets(address)
  if (v4) return isLinkLocalV4(v4[0], v4[1])
  const v6 = ipv6Hextets(address.replace(/^\[|\]$/g, ''))
  if (!v6) return false
  const [first = 0, , , , , sixth = 0, seventh = 0] = v6
  const isMappedV4 = v6.slice(0, 5).every((h) => h === 0) && sixth === 0xffff
  if (isMappedV4) return isLinkLocalV4(seventh >> 8, seventh & 0xff)
  const isLinkLocalV6 = (first & 0xffc0) === 0xfe80
  return (
    isLinkLocalV6 || v6.map((h) => h.toString(16)).join(':') === IPV6_METADATA
  )
}
