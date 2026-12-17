/**
 * Whether a page may read this path through the app: a plain GET under
 * /api/mixing/, never out of it (no `..`, encoded or not, no other host).
 */
export function isPageReadPath(path: unknown): path is string {
  if (typeof path !== 'string' || !path.startsWith('/api/mixing/')) return false
  const decoded = (() => {
    try {
      return decodeURIComponent(path)
    } catch {
      return null
    }
  })()
  return (
    decoded !== null &&
    !decoded.includes('..') &&
    !decoded.includes('\\') &&
    !path.includes('://') &&
    !path.startsWith('/api/mixing/mcp') &&
    !path.startsWith('/api/mixing/agents')
  )
}
