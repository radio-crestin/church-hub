import { normalizeIp, parseIp } from '../../node/parseIp'

/**
 * The network an address counts for in the per-IP limits: an IPv6 address
 * by its /64 (one household or phone gets a whole /64, so every address in
 * it is the same asker), an IPv4 address as it is.
 */
export function networkOf(ip: string): string {
  const parsed = parseIp(ip)
  if (parsed?.family !== 6) return normalizeIp(ip)
  return `${(parsed.value >> 64n).toString(16)}::/64`
}
