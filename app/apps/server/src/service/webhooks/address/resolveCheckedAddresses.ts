import { lookup } from 'node:dns/promises'

import { isBlockedAddress } from './isBlockedAddress'

/**
 * The addresses the URL's host resolves to now, once all of them are
 * checked (isBlockedAddress): a name that now points at the metadata
 * service is refused before each delivery, not only when saved. A lookup
 * slower than `timeoutMs` is a timeout.
 */
export async function resolveCheckedAddresses(
  url: URL,
  timeoutMs: number,
): Promise<string[] | 'dns_not_found' | 'blocked_address' | 'timeout'> {
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const found = await Promise.race([
    lookup(host, { all: true }).catch(() => null),
    Bun.sleep(timeoutMs).then(() => 'timeout' as const),
  ])
  if (found === 'timeout') return 'timeout'
  if (!found?.length) return 'dns_not_found'
  const addresses = found.map(({ address }) => address)
  return addresses.some(isBlockedAddress) ? 'blocked_address' : addresses
}
