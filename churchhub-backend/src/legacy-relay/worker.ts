interface Bindings {
  /** The backend that keeps the rooms, with its path prefix. */
  BACKEND_URL: string
}

/**
 * Passes the legacy host's signaling calls (`/signal/*`, the route in
 * wrangler.legacy-relay.toml) on to the current backend: released PCs, phones
 * and listener pages that name the old address meet in the same rooms as
 * everyone else, and nothing reads the old Worker's KV
 * (docs/backend-endpoint.md, "The old address").
 *
 * The backend limits calls per visitor, so it is told the address Cloudflare
 * saw (CF-Connecting-IP, which a visitor can't set), in place of whatever
 * the visitor claims in the headers it is read from.
 */
export default {
  fetch(request: Request, { BACKEND_URL }: Bindings): Promise<Response> {
    const { pathname, search } = new URL(request.url)
    const visitor = request.headers.get('CF-Connecting-IP') ?? ''
    const passedOn = new Request(`${BACKEND_URL}${pathname}${search}`, request)
    passedOn.headers.set('X-Forwarded-For', visitor)
    passedOn.headers.set('X-Real-IP', visitor)
    return fetch(passedOn)
  },
}
