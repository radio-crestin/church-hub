import type { Bindings } from '../types'
import { bindingsForBase } from './bindingsForBase'
import { matchPublicBase } from './matchPublicBase'
import { readPublicBases } from './readPublicBases'

interface FetchApp {
  fetch(request: Request, env: Bindings): Response | Promise<Response>
}

/** The same request at another path (body, headers and signal kept). */
function atPath(request: Request, url: URL, path: string): Request {
  const moved = new URL(url)
  moved.pathname = path
  return new Request(moved, {
    method: request.method,
    headers: request.headers,
    body: request.body,
    signal: request.signal,
    duplex: 'half',
  } as RequestInit)
}

/**
 * One entry for every public base the service answers on (readPublicBases):
 * a request on `https://hub.example.org/api/sync/…` reaches the routes as
 * `/sync/…`, with its links and Google callbacks on that base
 * (bindingsForBase); one on an alias host (or no known base) is served as it
 * came. `/cdn/…` goes to the public bucket objects, everything else to the
 * API, so the routes themselves never know a prefix.
 */
export function createHubFetch(apps: { api: FetchApp; cdn: FetchApp }) {
  return (request: Request, env: Bindings): Response | Promise<Response> => {
    const url = new URL(request.url)
    const match = matchPublicBase(readPublicBases(env), url)
    const inner = match && match.innerPath !== url.pathname
      ? atPath(request, url, match.innerPath)
      : request
    const bindings = match ? bindingsForBase(env, match.base) : env
    const path = match?.innerPath ?? url.pathname
    const app = path.startsWith('/cdn/') ? apps.cdn : apps.api
    return app.fetch(inner, bindings)
  }
}
