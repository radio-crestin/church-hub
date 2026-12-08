/** https, or a service on this machine (development and tests). */
export function isServiceUrl(value: string): boolean {
  try {
    const { protocol, hostname } = new URL(value)
    return (
      protocol === 'https:' ||
      (protocol === 'http:' &&
        (hostname === '127.0.0.1' || hostname === 'localhost'))
    )
  } catch {
    return false
  }
}
