import { isIP } from 'node:net'

/**
 * The addresses in dialling order: IPv4 first, then the families taking
 * turns (macOS lists IPv6 first, and a dead IPv6 path must not lose every
 * event).
 */
export function alternateFamilies(addresses: string[]): string[] {
  const v4 = addresses.filter((address) => isIP(address) === 4)
  const v6 = addresses.filter((address) => isIP(address) !== 4)
  return Array.from({ length: Math.max(v4.length, v6.length) }, (_, i) => [
    v4[i],
    v6[i],
  ])
    .flat()
    .filter((address): address is string => address !== undefined)
}
