import { ipv4Octets } from './ipv4Octets'

/** `::ffff:169.254.0.1` → `::ffff:a9fe:1`: a trailing IPv4 as two hextets. */
function withoutDottedTail(text: string): string | null {
  const dotted = text.match(/[\d.]+$/)?.[0]
  if (!dotted?.includes('.')) return text
  const octets = ipv4Octets(dotted)
  if (!octets) return null
  const [a, b, c, d] = octets
  const pair = [a * 256 + b, c * 256 + d].map((h) => h.toString(16))
  return `${text.slice(0, -dotted.length)}${pair.join(':')}`
}

const parseHextets = (part: string) =>
  part
    ? part
        .split(':')
        .map((h) => (/^[0-9a-f]{1,4}$/.test(h) ? Number.parseInt(h, 16) : NaN))
    : []

/** The 8 hextets of an IPv6 address (zone dropped), or null if not one. */
export function ipv6Hextets(address: string): number[] | null {
  const text = withoutDottedTail(address.split('%')[0]?.toLowerCase() ?? '')
  if (text === null) return null
  const [head = '', tail, ...more] = text.split('::')
  if (more.length > 0) return null
  const left = parseHextets(head)
  const right = tail === undefined ? [] : parseHextets(tail)
  const zeros = tail === undefined ? 0 : 8 - left.length - right.length
  if (tail !== undefined && zeros < 1) return null
  const hextets = [...left, ...Array<number>(zeros).fill(0), ...right]
  return hextets.length === 8 && !hextets.some(Number.isNaN) ? hextets : null
}
