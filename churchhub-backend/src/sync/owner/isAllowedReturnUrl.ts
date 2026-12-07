import { isAllowedOrigin } from '../../middleware/security'

/** The church PC's own server: http on localhost. */
export function isLoopback(url: URL): boolean {
  return (
    url.protocol === 'http:' &&
    (url.hostname === 'localhost' || url.hostname === '127.0.0.1')
  )
}

/**
 * Where a sign-in may hand its ticket: the church PC's own server on
 * loopback (the app's local callback), or an allowed web origin. Anything
 * else could collect another person's ticket.
 */
export function isAllowedReturnUrl(
  returnUrl: string,
  allowedOrigins: string | undefined
): boolean {
  let url: URL
  try {
    url = new URL(returnUrl)
  } catch {
    return false
  }
  return isLoopback(url) || isAllowedOrigin(url.origin, allowedOrigins)
}
