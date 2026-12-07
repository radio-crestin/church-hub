import type { Context } from 'hono'
import { SyncError } from './SyncError'

/** A JSON body's largest size once decompressed, unless the route allows more. */
export const JSON_BODY_MAX_BYTES = 8 * 1024 * 1024

function tooLarge(): SyncError {
  return new SyncError(413, 'too_large', 'Request is too large')
}

/** The body's bytes as sent: plain, or gunzipped as they stream in. */
function decodedBody(c: Context): ReadableStream<Uint8Array> | null {
  const body = c.req.raw.body
  const encoding = (c.req.header('Content-Encoding') ?? '').trim().toLowerCase()
  if (encoding === '' || encoding === 'identity') return body
  if (encoding === 'gzip' || encoding === 'x-gzip') {
    return body?.pipeThrough(new DecompressionStream('gzip')) ?? null
  }
  throw new SyncError(415, 'unsupported_encoding', 'Content-Encoding must be gzip')
}

/** The body as text, refused (413) once it decodes past `maxBytes`. */
async function readText(c: Context, maxBytes: number): Promise<string> {
  const declared = Number(c.req.header('Content-Length'))
  if (declared > maxBytes) throw tooLarge()
  const stream = decodedBody(c)
  if (!stream) return ''
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  const parts: string[] = []
  let total = 0
  for (;;) {
    let chunk: ReadableStreamReadResult<Uint8Array>
    try {
      chunk = await reader.read()
    } catch {
      throw new SyncError(400, 'invalid_request', 'Body is not valid gzip')
    }
    if (chunk.done) break
    total += chunk.value.byteLength
    if (total > maxBytes) {
      // Stops the decompression too: a gzip bomb never inflates past the limit.
      await reader.cancel().catch(() => undefined)
      throw tooLarge()
    }
    parts.push(decoder.decode(chunk.value, { stream: true }))
  }
  parts.push(decoder.decode())
  return parts.join('')
}

/**
 * The request's JSON body, sent plain or with `Content-Encoding: gzip`
 * (decompressed as it streams in). 413 too_large once it decodes past
 * `maxBytes`, counted as it arrives, so neither a body without (or lying
 * about) its Content-Length nor a gzip bomb gets further; 415 for another
 * encoding; 400 when it is not JSON.
 */
export async function readJsonBody(
  c: Context,
  maxBytes = JSON_BODY_MAX_BYTES
): Promise<unknown> {
  const text = await readText(c, maxBytes)
  try {
    return JSON.parse(text)
  } catch {
    throw new SyncError(400, 'invalid_request', 'Body must be JSON')
  }
}
