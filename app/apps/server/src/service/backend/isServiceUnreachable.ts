/**
 * Whether an error means the backend is not there to answer (refused, reset,
 * a name that doesn't resolve, a request that timed out, or a 5xx; Bun's
 * words and a browser's), as
 * opposed to a backend that answered and said no (a refused token, a
 * conflict). Only the first is an outage the app rides out in silence.
 */
export function isServiceUnreachable(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  if (error.name === 'TimeoutError' || error.name === 'AbortError') return true
  return UNREACHABLE_MESSAGE.test(error.message)
}

const UNREACHABLE_MESSAGE = new RegExp(
  [
    'unable to connect',
    'fetch failed',
    // A browser's (the web app's own server): Chrome, Safari.
    'failed to fetch',
    'load failed',
    'econnrefused',
    'connectionrefused',
    'econnreset',
    'connectionclosed',
    'socket connection was closed',
    'enotfound',
    'eai_again',
    'getaddrinfo',
    'timed out',
    'network',
    // An answer with a 5xx status, as the sync and relay code word it.
    '(?:service|failed:|http) 5\\d\\d\\b',
  ].join('|'),
  'i',
)
