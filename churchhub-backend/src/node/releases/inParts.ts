/** What one part of an upload holds; S3 wants at least 5 MB in all but the last. */
const PART_BYTES = 8 * 1024 * 1024

/** A body's bytes in parts of 8 MB, the last one smaller. Only one is held at a time. */
export async function* inParts(body: AsyncIterable<Uint8Array>): AsyncGenerator<Uint8Array> {
  let part = new Uint8Array(PART_BYTES)
  let filled = 0
  for await (const chunk of body) {
    for (let at = 0; at < chunk.byteLength; ) {
      const piece = chunk.subarray(at, at + PART_BYTES - filled)
      part.set(piece, filled)
      filled += piece.byteLength
      at += piece.byteLength
      if (filled < PART_BYTES) continue
      yield part
      part = new Uint8Array(PART_BYTES)
      filled = 0
    }
  }
  if (filled) yield part.subarray(0, filled)
}
