import { inflateRawSync } from 'node:zlib'

/** One file of a zip (a .nupkg is one), stored or deflated, without inflating the rest. */
export function zipEntry(zip: Buffer, wanted: string): Buffer {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  if (end < 0) throw new Error('Not a zip file')
  const count = zip.readUInt16LE(end + 10)
  let at = zip.readUInt32LE(end + 16)
  for (let i = 0; i < count; i++) {
    const method = zip.readUInt16LE(at + 10)
    const compressed = zip.readUInt32LE(at + 20)
    const nameLength = zip.readUInt16LE(at + 28)
    const extraLength = zip.readUInt16LE(at + 30)
    const commentLength = zip.readUInt16LE(at + 32)
    const local = zip.readUInt32LE(at + 42)
    const name = decodeURIComponent(
      zip.toString('utf-8', at + 46, at + 46 + nameLength),
    )
    if (name === wanted) {
      const start =
        local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
      const raw = zip.subarray(start, start + compressed)
      if (method === 0) return Buffer.from(raw)
      if (method === 8) return inflateRawSync(raw)
      throw new Error(`${wanted}: zip method ${method}`)
    }
    at += 46 + nameLength + extraLength + commentLength
  }
  throw new Error(`No ${wanted} in the package`)
}
