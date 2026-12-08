import type { MiddlewareHandler } from 'hono'

const NONE = "frame-ancestors 'none'"

/**
 * No answer of this service is a page to show inside another: every one
 * sends CSP `frame-ancestors 'none'`, added to the policy a page already
 * has unless it names its framers itself. So a frame that ends up here
 * (a custom page that redirects to the hub) shows nothing, whatever it
 * was allowed.
 */
export function refuseFraming(): MiddlewareHandler {
  return async (c, next) => {
    await next()
    const policy = c.res.headers.get('Content-Security-Policy')
    if (!policy) c.res.headers.set('Content-Security-Policy', NONE)
    else if (!/(^|;)\s*frame-ancestors\s/.test(policy)) {
      c.res.headers.set('Content-Security-Policy', `${policy}; ${NONE}`)
    }
  }
}
