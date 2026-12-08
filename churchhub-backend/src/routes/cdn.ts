import { Hono } from 'hono'
import type { Context } from 'hono'
import type { Bindings } from '../types'
import { cdnCacheControl, NO_STORE } from '../cdn/cdnCacheControl'
import { isPublicKey } from '../cdn/isPublicKey'
import { OPAQUE_TYPE, safeContentType } from '../cdn/safeContentType'
import { requestLogger } from '../middleware/requestLogger'

/**
 * GET|HEAD /cdn/<key>: the bucket's public objects on this service's own
 * host, for the CDN in front of it to cache (S3_PUBLIC_URL may point here).
 * The bucket is read anonymously, so only what it already serves to anyone
 * comes out, and only under the public prefixes (isPublicKey). Conditional
 * and range requests pass through; Cache-Control is set by the object's kind.
 */
const cdn = new Hono<{ Bindings: Bindings }>()
cdn.use('*', requestLogger())

/** What a reader needs from the bucket's answer; nothing else is passed on. */
const PASSED_HEADERS = ['Content-Length', 'Content-Range', 'Accept-Ranges', 'ETag', 'Last-Modified']
const PASSED_STATUSES = new Set([200, 206, 304, 416])
const FORWARDED_HEADERS = ['Range', 'If-None-Match', 'If-Modified-Since']

/**
 * Public data on the app's origin: readable from any page, never runnable
 * as one, nor shown inside one.
 */
const BASE_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Expose-Headers': 'ETag, Content-Length, Content-Range, Accept-Ranges',
  'Content-Security-Policy': "sandbox; default-src 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
}

function notFound(c: Context<{ Bindings: Bindings }>, status: 404 | 502 = 404) {
  return c.body(null, status, { ...BASE_HEADERS, 'Cache-Control': NO_STORE })
}

/** A page on another origin reading a range or revalidating asks first. */
cdn.options('/cdn/*', (c) =>
  c.body(null, 204, {
    ...BASE_HEADERS,
    'Access-Control-Allow-Methods': 'GET, HEAD',
    'Access-Control-Allow-Headers': FORWARDED_HEADERS.join(', '),
    'Access-Control-Max-Age': '86400',
  })
)

cdn.on(['GET', 'HEAD'], '/cdn/*', async (c) => {
  const key = new URL(c.req.url).pathname.slice('/cdn/'.length)
  const { S3_ENDPOINT, S3_BUCKET } = c.env
  if (!S3_ENDPOINT || !S3_BUCKET || !isPublicKey(key)) return notFound(c)

  const headers = new Headers({ 'Accept-Encoding': 'identity' })
  for (const name of FORWARDED_HEADERS) {
    const value = c.req.header(name)
    if (value) headers.set(name, value)
  }
  const upstream = await fetch(`${S3_ENDPOINT.replace(/\/+$/, '')}/${S3_BUCKET}/${key}`, {
    method: c.req.method,
    headers,
    redirect: 'manual',
  }).catch((error: unknown) => {
    console.error('[cdn] bucket unreachable:', (error as Error).message)
    return null
  })
  if (!upstream) return notFound(c, 502)
  if (!PASSED_STATUSES.has(upstream.status)) {
    await upstream.body?.cancel()
    // Private or missing objects look the same: 404. The store failing: 502.
    return notFound(c, upstream.status >= 500 ? 502 : 404)
  }

  const answer = new Headers(BASE_HEADERS)
  for (const name of PASSED_HEADERS) {
    const value = upstream.headers.get(name)
    if (value) answer.set(name, value)
  }
  const type = safeContentType(upstream.headers.get('Content-Type'))
  answer.set('Content-Type', type)
  // Anything but what the service publishes (an HTML, SVG or XML file
  // among them) is a download, never a page.
  if (type === OPAQUE_TYPE) answer.set('Content-Disposition', 'attachment')
  answer.set('Cache-Control', upstream.status === 416 ? NO_STORE : cdnCacheControl(key))
  const body = c.req.method === 'HEAD' || upstream.status === 304 ? null : upstream.body
  return new Response(body, { status: upstream.status, headers: answer })
})

cdn.notFound((c) => notFound(c))

export default cdn
