import type { MiddlewareHandler } from 'hono'

/** The sync spec and its rendered docs: the same for everyone, five minutes. */
const PUBLIC_DOCS = /^\/sync\/(openapi\.json|docs)$/
export const PUBLIC_DOCS_CACHE_CONTROL = 'public, max-age=300'
/** Everything else the API answers is someone's own, or changes at once. */
export const API_CACHE_CONTROL = 'no-store'

/**
 * Caching for every API answer that doesn't name its own (a shared song's
 * minute, /health's no-store keep theirs): the public docs five minutes,
 * anything else never stored, by the browser or by a CDN in front.
 */
export const defaultCacheControl: MiddlewareHandler = async (c, next) => {
  await next()
  if (c.res.headers.has('Cache-Control')) return
  const publicDocs = c.req.method === 'GET' && PUBLIC_DOCS.test(c.req.path)
  c.res.headers.set(
    'Cache-Control',
    publicDocs ? PUBLIC_DOCS_CACHE_CONTROL : API_CACHE_CONTROL
  )
}
