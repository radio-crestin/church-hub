export type Ipv4Octets = [number, number, number, number]

/** The 4 octets of a dotted IPv4 address, or null if not one. */
export function ipv4Octets(address: string): Ipv4Octets | null {
  const octets = address.split('.').map(Number)
  const valid =
    octets.length === 4 &&
    octets.every((o) => Number.isInteger(o) && o >= 0 && o <= 255)
  return valid ? (octets as Ipv4Octets) : null
}
