const BASE = 'http://page.invalid'

/** Paths a page never reads: the agent endpoint and its connection, which holds the agent token. */
const CLOSED = ['/api/mixing/mcp', '/api/mixing/agents']

/**
 * The path a page may read through the app, resolved the way the browser
 * will send it (dot segments, encoded or not, folded away), or null: a plain
 * GET under /api/mixing/, never another host, the agent endpoint or its
 * connection. The caller fetches what this returns, so the path checked is
 * the path sent.
 */
export function pageReadPath(path: unknown): string | null {
  if (typeof path !== 'string' || !path.startsWith('/')) return null
  let url: URL
  try {
    url = new URL(path, BASE)
  } catch {
    return null
  }
  if (url.origin !== BASE || url.username || url.password) return null
  const { pathname } = url
  const closed = CLOSED.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
  if (!pathname.startsWith('/api/mixing/') || closed) return null
  return `${pathname}${url.search}`
}
