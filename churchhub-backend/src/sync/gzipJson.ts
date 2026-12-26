/** Text handed to the compressor at a time. */
const CHUNK_CHARS = 64 * 1024

/**
 * The pieces of `value`'s JSON, as JSON.stringify writes it: a top-level
 * array field (a snapshot's songs or slides) one element at a time, so a
 * whole library never becomes one string.
 */
function* jsonPieces(value: unknown): Generator<string> {
  if (
    value === null ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    typeof (value as { toJSON?: unknown }).toJSON === 'function'
  ) {
    yield JSON.stringify(value)
    return
  }
  let separator = '{'
  for (const [key, field] of Object.entries(value)) {
    const text = Array.isArray(field) ? '' : JSON.stringify(field)
    if (text === undefined) continue
    yield `${separator}${JSON.stringify(key)}:`
    separator = ','
    if (!Array.isArray(field)) {
      yield text
      continue
    }
    yield '['
    for (let i = 0; i < field.length; i++) {
      yield `${i ? ',' : ''}${JSON.stringify(field[i]) ?? 'null'}`
    }
    yield ']'
  }
  yield separator === '{' ? '{}' : '}'
}

/**
 * JSON, gzipped with the platform's CompressionStream (Workers, Bun, Node).
 * It is compressed as it is written, a piece at a time (jsonPieces), so
 * only the compressed bytes are ever held whole.
 */
export async function gzipJson(value: unknown): Promise<Uint8Array<ArrayBuffer>> {
  const gzip = new CompressionStream('gzip')
  const compressed = new Response(gzip.readable).arrayBuffer()
  const writer = gzip.writable.getWriter()
  const encoder = new TextEncoder()
  try {
    let pending = ''
    for (const piece of jsonPieces(value)) {
      pending += piece
      if (pending.length < CHUNK_CHARS) continue
      await writer.write(encoder.encode(pending))
      pending = ''
    }
    await writer.write(encoder.encode(pending))
    await writer.close()
  } catch (error) {
    await writer.abort(error)
    await compressed.catch(() => undefined)
    throw error
  }
  return new Uint8Array(await compressed)
}

/** The reverse of gzipJson. */
export async function gunzipJson<T>(bytes: ArrayBuffer): Promise<T> {
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'))
  return JSON.parse(await new Response(stream).text()) as T
}
