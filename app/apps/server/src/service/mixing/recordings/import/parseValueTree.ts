import type { XmlNode } from './xmlNodes'

/** A JUCE ValueTree written with writeToStream (Waveform's quick saves): names, properties and children. */
export function parseValueTree(buf: Buffer): XmlNode {
  let at = 0
  const byte = () => {
    const b = buf[at++]
    if (b === undefined) throw new Error('truncated')
    return b
  }
  const string = () => {
    const end = buf.indexOf(0, at)
    if (end < 0) throw new Error('truncated')
    const s = buf.toString('utf8', at, end)
    at = end + 1
    return s
  }
  // writeCompressedInt: a byte with the count of little-endian bytes that follow (top bit: negative).
  const compressedInt = () => {
    const head = byte()
    const count = head & 0x7f
    if (count > 4) throw new Error('bad int')
    let n = 0
    for (let i = 0; i < count; i++) n |= byte() << (8 * i)
    return head & 0x80 ? -n : n
  }
  const value = (): string => {
    const size = compressedInt()
    if (size <= 0) return ''
    const marker = buf[at]
    const body = at + 1
    at += size
    if (at > buf.length) throw new Error('truncated')
    switch (marker) {
      case 1:
        return String(buf.readInt32LE(body))
      case 2:
        return '1'
      case 3:
        return '0'
      case 4:
        return String(buf.readDoubleLE(body))
      case 5:
        return buf.toString('utf8', body, body + size - 2)
      case 6:
        return String(buf.readBigInt64LE(body))
      default:
        return ''
    }
  }
  const node = (depth: number): XmlNode => {
    if (depth > 64) throw new Error('too deep')
    const name = string()
    const attrs: Record<string, string> = {}
    const props = compressedInt()
    for (let i = 0; i < props; i++) {
      const key = string()
      attrs[key] = value()
    }
    const count = compressedInt()
    const children: XmlNode[] = []
    for (let i = 0; i < count; i++) children.push(node(depth + 1))
    return { name, attrs, children }
  }
  return node(0)
}
