/**
 * Why a delivery got no HTTP answer, as a category: never the network
 * error's own text, which can hold the URL and its token. (A category still
 * tells an open port from a closed one: Send test needs settings.edit, and
 * the church's network is an allowed target by design.)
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

/**
 * Certificate and handshake failures: CERT_HAS_EXPIRED,
 * UNABLE_TO_VERIFY_LEAF_SIGNATURE, DEPTH_ZERO_SELF_SIGNED_CERT,
 * SELF_SIGNED_CERT_IN_CHAIN, ERR_TLS_CERT_ALTNAME_INVALID, EPROTO…
 */
const TLS_CODES = /CERT|TLS|SSL|SELF_SIGNED|UNABLE_TO_VERIFY|EPROTO/i

/** The category of a fetch error (Bun's error codes). */
export function toDeliveryFailure(error: unknown): DeliveryFailure {
  const { name, code } = (error ?? {}) as { name?: string; code?: unknown }
  if (name === 'TimeoutError') return 'timeout'
  if (code === 'ECONNREFUSED' || code === 'ConnectionRefused') {
    return 'connection_refused'
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'dns_not_found'
  if (typeof code === 'string' && TLS_CODES.test(code)) return 'tls_error'
  return 'unreachable'
}
