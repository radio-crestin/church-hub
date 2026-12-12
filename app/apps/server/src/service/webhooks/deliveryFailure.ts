/**
 * Why a delivery got no HTTP answer, as a category: never the network
 * error's own text, which can name addresses and ports (Send test must not
 * read as a LAN scanner) or the URL itself.
 */
export const DELIVERY_FAILURES = [
  'timeout',
  'connection_refused',
  'dns_not_found',
  'tls_error',
  'unreachable',
  'blocked_address',
] as const

export type DeliveryFailure = (typeof DELIVERY_FAILURES)[number]

/** The category of a fetch error (Bun's error codes). */
export function toDeliveryFailure(error: unknown): DeliveryFailure {
  const { name, code } = (error ?? {}) as { name?: string; code?: unknown }
  if (name === 'TimeoutError') return 'timeout'
  if (code === 'ECONNREFUSED' || code === 'ConnectionRefused') {
    return 'connection_refused'
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'dns_not_found'
  if (
    typeof code === 'string' &&
    /CERT|TLS|SSL|SELF_SIGNED|EPROTO/i.test(code)
  ) {
    return 'tls_error'
  }
  return 'unreachable'
}
