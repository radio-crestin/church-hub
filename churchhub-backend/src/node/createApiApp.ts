import { Hono } from 'hono'
import type { MiddlewareHandler } from 'hono'
import { compress } from 'hono/compress'
import { etag } from 'hono/etag'
import { notFound, onError } from '../appHandlers'
import type { Bindings } from '../types'
import { defaultCacheControl } from './defaultCacheControl'

const withEtag = etag()
/** ETag and 304 for reads only: a write's answer is never revalidated. */
const etagOnReads: MiddlewareHandler = (c, next) =>
  c.req.method === 'GET' || c.req.method === 'HEAD' ? withEtag(c, next) : next()

/**
 * The API as the Node runtime serves it: the Worker's app, plus HTTP caching
 * (each answer's Cache-Control, an ETag on reads and a 304 when it still
 * matches) and gzip for answers over 1 KB. The Worker itself stays as it is.
 */
export function createApiApp(app: Hono<{ Bindings: Bindings }>) {
  const api = new Hono<{ Bindings: Bindings }>()
  api.use('*', compress())
  api.use('*', etagOnReads)
  api.use('*', defaultCacheControl)
  api.route('/', app)
  api.notFound(notFound)
  api.onError(onError)
  return api
}
