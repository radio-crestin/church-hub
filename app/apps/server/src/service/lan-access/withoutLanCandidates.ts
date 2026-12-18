import { BlockList, isIP } from 'node:net'

import { isLanAccessOn } from './lanAccessState'

const LAN = new BlockList()
LAN.addSubnet('10.0.0.0', 8, 'ipv4')
LAN.addSubnet('172.16.0.0', 12, 'ipv4')
LAN.addSubnet('192.168.0.0', 16, 'ipv4')
LAN.addSubnet('169.254.0.0', 16, 'ipv4')
LAN.addSubnet('fc00::', 7, 'ipv6')
LAN.addSubnet('fe80::', 10, 'ipv6')

/**
 * A device's address on a local network: a private or link-local IP, or a
 * name (a browser's mDNS `.local` candidate, which werift would look up by
 * multicast DNS).
 */
function isLanAddress(address: string): boolean {
  const family = isIP(address)
  if (family === 0) return true
  return LAN.check(address, family === 4 ? 'ipv4' : 'ipv6')
}

/** `a=candidate:<foundation> <component> <transport> <priority> <address> …` */
function isLanCandidate(line: string): boolean {
  if (!line.startsWith('a=candidate:')) return false
  const address = line.split(' ')[4]
  return address !== undefined && isLanAddress(address)
}

/**
 * A peer's SDP without its candidates on the local network while LAN access
 * is off: werift would resolve their names by multicast DNS and send its
 * checks to them, which is what makes macOS ask "find devices on your local
 * network" with no link made (T-286). The peer is still reached over the
 * internet (its server-reflexive and relayed candidates).
 */
export function withoutLanCandidates(sdp: string): string {
  if (isLanAccessOn()) return sdp
  return sdp
    .split(/\r?\n/)
    .filter((line) => !isLanCandidate(line))
    .join('\r\n')
}
