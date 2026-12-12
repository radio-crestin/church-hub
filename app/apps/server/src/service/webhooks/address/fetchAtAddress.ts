import { isIP } from 'node:net'

/**
 * Fetches `url` from `address`, the one resolved and checked: nothing
 * resolves the name again between the check and the connection (DNS
 * rebinding). The URL keeps its name in `Host` and, over HTTPS, in
 * `tls.serverName`, which Bun uses for SNI and verifies the certificate
 * against. No proxy (it would be judged on the address); redirects stay off.
 */
export function fetchAtAddress(
  url: URL,
  address: string,
  init: RequestInit & { headers: Record<string, string> },
): Promise<Response> {
  const literal = url.hostname.replace(/^\[|\]$/g, '')
  if (isIP(literal)) {
    return fetch(url, {
      ...init,
      proxy: false,
      redirect: 'manual',
    } as RequestInit)
  }
  const target = new URL(url)
  target.hostname = isIP(address) === 6 ? `[${address}]` : address
  return fetch(target, {
    ...init,
    headers: { ...init.headers, Host: url.host },
    ...(url.protocol === 'https:' && { tls: { serverName: url.hostname } }),
    proxy: false,
    redirect: 'manual',
  } as RequestInit)
}
