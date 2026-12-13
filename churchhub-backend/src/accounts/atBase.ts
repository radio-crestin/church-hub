/**
 * The request at its public address under `base` (e.g.
 * `https://hub.example.org/api` + `/accounts/…`): better-auth matches its
 * routes and builds its callbacks on the public address, while the hub's
 * ingress takes the base's path off before the request gets here.
 */
export function atBase(request: Request, base: string): Request {
  const url = new URL(request.url)
  const prefix = new URL(base).pathname.replace(/\/+$/, '')
  if (!prefix || url.pathname.startsWith(`${prefix}/`)) return request
  return new Request(`${base}${url.pathname}${url.search}`, {
    method: request.method,
    headers: request.headers,
    body: request.body,
    signal: request.signal,
    duplex: 'half',
  } as RequestInit)
}
