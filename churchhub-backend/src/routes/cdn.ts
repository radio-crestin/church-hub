import { Hono } from 'hono'
import type { Bindings } from '../types'
import { isPublicKey } from '../cdn/isPublicKey'
import { emptyAnswer, FORWARDED_HEADERS, PUBLIC_HEADERS, proxyBucketObject } from '../cdn/proxyBucketObject'
import { requestLogger } from '../middleware/requestLogger'
import { serveReleases } from '../releases/serveReleases'

/**
 * GET|HEAD /cdn/<key>: the bucket's public objects on this service's own
 * host, for the CDN in front of it to cache (S3_PUBLIC_URL may point here).
 * The bucket is read anonymously, so only what it already serves to anyone
 * comes out, and only under the public prefixes (isPublicKey). Conditional
 * and range requests pass through; Cache-Control is set by the object's kind.
 * `releases/…` answers from the hub's own record of what it copied.
 */
const cdn = new Hono<{ Bindings: Bindings }>()
cdn.use('*', requestLogger())

/** A page on another origin reading a range or revalidating asks first. */
cdn.options('/cdn/*', (c) =>
  c.body(null, 204, {
    ...PUBLIC_HEADERS,
    'Access-Control-Allow-Methods': 'GET, HEAD',
    'Access-Control-Allow-Headers': FORWARDED_HEADERS.join(', '),
    'Access-Control-Max-Age': '86400',
  })
)

cdn.on(['GET', 'HEAD'], '/cdn/*', async (c) => {
  const key = new URL(c.req.url).pathname.slice('/cdn/'.length)
  if (key.startsWith('releases/')) return serveReleases(c, key.slice('releases/'.length))
  if (!isPublicKey(key)) return emptyAnswer(404)
  return proxyBucketObject(c, key)
})

cdn.notFound(() => emptyAnswer(404))

export default cdn
