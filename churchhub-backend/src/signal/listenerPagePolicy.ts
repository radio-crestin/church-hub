/**
 * The listener page's Content-Security-Policy: its one inline script runs by
 * its nonce, it talks only to the relay that served it, and nothing else
 * loads (no frames, forms, plugins or base changes).
 */
export function listenerPagePolicy(baseUrl: string, nonce: string): string {
  return [
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    "style-src 'unsafe-inline'",
    `connect-src 'self' ${baseUrl}`,
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ')
}
