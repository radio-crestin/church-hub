/**
 * The header that carries the visitor's address: Cloudflare sets it on the
 * Worker, and the Node entry sets it on every request from trusted proxies
 * only (src/node/resolveClientIp.ts reads X-Forwarded-For from the right,
 * skipping TRUSTED_PROXY_CIDRS), replacing any value the client sent
 * (src/node/withClientIp.ts).
 */
export const CLIENT_IP_HEADER = 'CF-Connecting-IP'

/** The visitor's address on a request that came through the entry; 'unknown' when it has none. */
export const requestIp = (request: Request | undefined): string =>
  request?.headers.get(CLIENT_IP_HEADER) ?? 'unknown'
