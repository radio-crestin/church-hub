import type { MiddlewareHandler } from 'hono'

/** Headers a 304 keeps (RFC 9110 §15.4.5); the rest of the 200's go. */
const KEPT_ON_304 = ['Cache-Control', 'Content-Location', 'Date', 'ETag', 'Expires', 'Vary']
/** A live stream never ends: hashing it would wait forever. */
const STREAM = /^\s*text\/event-stream/i

const hex = (bytes: ArrayBuffer) =>
  [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('')

const matches = (ifNoneMatch: string | undefined, etag: string) =>
  ifNoneMatch === '*' ||
  (ifNoneMatch?.match(/"[^"]*"/g) ?? ([] as string[])).includes(etag.replace(/^W\//, ''))

/**
 * Conditional GET for reads: an answer gets an ETag (its own, or a hash of
 * its body) and a 304 without a body while the client's still matches.
 * Writes, errors and event streams (shared screens' live stream) pass as
 * they are.
 */
export const conditionalGet: MiddlewareHandler = async (c, next) => {
  await next()
  const read = c.req.method === 'GET' || c.req.method === 'HEAD'
  const res = c.res
  if (!read || !res.ok || !res.body || STREAM.test(res.headers.get('Content-Type') ?? '')) {
    return
  }
  const etag =
    res.headers.get('ETag') ??
    `W/"${hex(await crypto.subtle.digest('SHA-1', await res.clone().arrayBuffer()))}"`
  if (!matches(c.req.header('If-None-Match'), etag)) {
    res.headers.set('ETag', etag)
    return
  }
  await res.body.cancel()
  // Hono carries the old answer's headers onto the new one: keep only these.
  c.res = new Response(null, { status: 304, headers: { ETag: etag } })
  const kept = new Set(KEPT_ON_304.map((name) => name.toLowerCase()))
  for (const name of [...c.res.headers.keys()]) {
    if (!kept.has(name)) c.res.headers.delete(name)
  }
}
