import type { MiddlewareHandler } from 'hono'

/**
 * Tells clients they may gzip their request bodies (`Accept-Encoding` on a
 * response, RFC 7694): readJsonBody decompresses them. A client that has not
 * seen it (an older service) sends them plain.
 */
export const advertiseGzipBodies: MiddlewareHandler = async (c, next) => {
  await next()
  c.res.headers.set('Accept-Encoding', 'gzip')
}
