/** Text handed to the compressor at a time; the event loop gets a turn between. */
const CHUNK_CHARS = 64 * 1024
/**
 * Objects and arrays this deep are written an entry at a time; deeper ones
 * whole: a request body (0), its manifest or changes (1), their songs (2).
 */
const STREAMED_DEPTH = 2

/** A plain object or array, written as JSON.stringify would (no toJSON). */
function isContainer(value: unknown): value is object {
  return (
    value !== null &&
    typeof value === 'object' &&
    typeof (value as { toJSON?: unknown }).toJSON !== 'function'
  )
}

/** `value`'s JSON, exactly as JSON.stringify writes it, an entry at a time. */
function* jsonPieces(value: unknown, depth = 0): Generator<string> {
  if (depth > STREAMED_DEPTH || !isContainer(value)) {
    yield JSON.stringify(value) ?? 'null'
    return
  }
  if (Array.isArray(value)) {
    yield '['
    for (let i = 0; i < value.length; i++) {
      if (i > 0) yield ','
      yield* jsonPieces(value[i], depth + 1)
    }
    yield ']'
    return
  }
  let separator = '{'
  for (const [key, field] of Object.entries(value)) {
    if (!isContainer(field) && JSON.stringify(field) === undefined) continue
    yield `${separator}${JSON.stringify(key)}:`
    separator = ','
    yield* jsonPieces(field, depth + 1)
  }
  yield separator === '{' ? '{}' : '}'
}

const nextTurn = () => new Promise<void>((resolve) => setImmediate(resolve))

/**
 * `value` as a gzipped JSON request body, produced as it is sent: a chunk of
 * text at a time, compressed on the way, the event loop free between
 * chunks. The whole body is never one string, and the app keeps answering
 * (its API, screens and phones) while a large library uploads.
 */
export function gzipJsonStream(value: unknown): ReadableStream<Uint8Array> {
  const pieces = jsonPieces(value)
  const encoder = new TextEncoder()
  const text = new ReadableStream<Uint8Array<ArrayBuffer>>(
    {
      async pull(controller) {
        await nextTurn()
        let chunk = ''
        for (;;) {
          const next = pieces.next()
          if (next.done) {
            if (chunk) controller.enqueue(encoder.encode(chunk))
            controller.close()
            return
          }
          chunk += next.value
          if (chunk.length >= CHUNK_CHARS) {
            controller.enqueue(encoder.encode(chunk))
            return
          }
        }
      },
    },
    { highWaterMark: 0 },
  )
  return text.pipeThrough(new CompressionStream('gzip'))
}
