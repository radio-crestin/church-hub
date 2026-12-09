import type { MiddlewareHandler } from 'hono'
import type { Bindings } from '../types'

/** A shared screen's gallery files (routes/sharedScreens). */
const SHARED_MEDIA = /^\/shared-screens\/[^/]+\/media\/[^/]+$/

/**
 * Lets pages on other origins show a shared screen's gallery files in
 * <img> and <video> (Cross-Origin-Resource-Policy: cross-origin), which the
 * secure headers' default (same-origin) blocks. Runs outside them, so its
 * header is the last word; every other route keeps same-origin.
 */
export function shareMediaAcrossOrigins(): MiddlewareHandler<{ Bindings: Bindings }> {
  return async (c, next) => {
    await next()
    if (SHARED_MEDIA.test(new URL(c.req.url).pathname)) {
      c.res.headers.set('Cross-Origin-Resource-Policy', 'cross-origin')
    }
  }
}
