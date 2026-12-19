/** Hop-by-hop headers (RFC 9110 §7.6.1) and what the proxy owns: never passed on. */
const HOP = [
  'connection',
  'keep-alive',
  'proxy-connection',
  'transfer-encoding',
  'te',
  'trailer',
  'upgrade',
  'host',
  'content-length',
]

/**
 * What never crosses to the program: a person's Church Hub credentials, and
 * compression (so the body passes through as it is).
 */
export const REQUEST_DROPPED = new Set([
  ...HOP,
  'cookie',
  'authorization',
  'x-user-auth',
  'accept-encoding',
])

/**
 * What never comes back from the program: a cookie it would set on Church
 * Hub's address, and an encoding fetch already undid.
 */
export const RESPONSE_DROPPED = new Set([
  ...HOP,
  'set-cookie',
  'content-encoding',
])

/** A copy of the headers without these names. */
export function copyHeaders(from: Headers, dropped: Set<string>): Headers {
  const headers = new Headers()
  from.forEach((value, name) => {
    if (!dropped.has(name.toLowerCase())) headers.append(name, value)
  })
  return headers
}
