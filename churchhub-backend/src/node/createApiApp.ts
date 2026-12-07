import { Hono } from 'hono'
import { compress } from 'hono/compress'
import { notFound, onError } from '../appHandlers'
import type { Bindings } from '../types'
import { conditionalGet } from './conditionalGet'
import { defaultCacheControl } from './defaultCacheControl'

/**
 * The API as the Node runtime serves it: the Worker's app, plus HTTP caching
 * (each answer's Cache-Control, an ETag on reads and a 304 when it still
 * matches; never on an event stream) and gzip (Hono leaves event streams
 * alone). The Worker itself stays as it is.
 */
export function createApiApp(app: Hono<{ Bindings: Bindings }>) {
  const api = new Hono<{ Bindings: Bindings }>()
  api.use('*', compress())
  api.use('*', conditionalGet)
  api.use('*', defaultCacheControl)
  api.route('/', app)
  api.notFound(notFound)
  api.onError(onError)
  return api
}
