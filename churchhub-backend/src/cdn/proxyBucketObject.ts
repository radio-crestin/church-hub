import type { Context } from 'hono'
import type { Bindings } from '../types'
import { cdnCacheControl, NO_STORE } from './cdnCacheControl'
import { OPAQUE_TYPE, safeContentType } from './safeContentType'

/** What a reader needs from the bucket's answer; nothing else is passed on. */
const PASSED_HEADERS = ['Content-Length', 'Content-Range', 'Accept-Ranges', 'ETag', 'Last-Modified']
const PASSED_STATUSES = new Set([200, 206, 304, 416])
export const FORWARDED_HEADERS = ['Range', 'If-None-Match', 'If-Modified-Since']

/**
 * Public data on the service's origin: readable from any page, never
 * runnable as one, nor shown inside one.
 */
export const PUBLIC_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Expose-Headers': 'ETag, Content-Length, Content-Range, Accept-Ranges',
  'Content-Security-Policy': "sandbox; default-src 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
}

export function emptyAnswer(status: number) {
  return new Response(null, { status, headers: { ...PUBLIC_HEADERS, 'Cache-Control': NO_STORE } })
}

/**
 * One public bucket object (`key`, checked by the caller), read anonymously
 * and passed on: conditional and range requests pass through, the type is
 * one the service publishes or bytes (an attachment), the cache rule is by
 * the object's kind unless the caller sets one (`cacheControl`). The
 * bucket's address never reaches the reader.
 */
export async function proxyBucketObject(
  c: Context<{ Bindings: Bindings }>,
  key: string,
  cacheControl = cdnCacheControl(key)
): Promise<Response> {
  const { S3_ENDPOINT, S3_BUCKET } = c.env
  if (!S3_ENDPOINT || !S3_BUCKET) return emptyAnswer(404)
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
  if (!upstream) return emptyAnswer(502)
  if (!PASSED_STATUSES.has(upstream.status)) {
    await upstream.body?.cancel()
    // Private or missing objects look the same: 404. The store failing: 502.
    return emptyAnswer(upstream.status >= 500 ? 502 : 404)
  }

  const answer = new Headers(PUBLIC_HEADERS)
  for (const name of PASSED_HEADERS) {
    const value = upstream.headers.get(name)
    if (value) answer.set(name, value)
  }
  const type = safeContentType(upstream.headers.get('Content-Type'))
  answer.set('Content-Type', type)
  // Anything but what the service publishes (an HTML, SVG or XML file
  // among them) is a download, never a page.
  if (type === OPAQUE_TYPE) answer.set('Content-Disposition', 'attachment')
  answer.set('Cache-Control', upstream.status === 416 ? NO_STORE : cacheControl)
  const body = c.req.method === 'HEAD' || upstream.status === 304 ? null : upstream.body
  return new Response(body, { status: upstream.status, headers: answer })
}
