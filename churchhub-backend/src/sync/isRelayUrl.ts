/** A signaling relay's address: https, or a service on this machine (development and tests). */
export function isRelayUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2048) return false
  try {
    const { protocol, hostname } = new URL(value)
    return (
      protocol === 'https:' ||
      (protocol === 'http:' && (hostname === '127.0.0.1' || hostname === 'localhost'))
    )
  } catch {
    return false
  }
}
