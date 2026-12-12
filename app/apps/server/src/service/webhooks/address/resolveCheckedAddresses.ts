import { lookup } from 'node:dns/promises'

import { isBlockedAddress } from './isBlockedAddress'

/**
 * The addresses the URL's host resolves to now, to dial in order, once all
 * of them are checked (isBlockedAddress): a name that now points at the
 * metadata service is refused before each delivery, not only when saved.
 */
export async function resolveCheckedAddresses(
  url: URL,
): Promise<string[] | 'dns_not_found' | 'blocked_address'> {
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const found = await lookup(host, { all: true }).catch(() => null)
  if (!found?.length) return 'dns_not_found'
  const addresses = found.map(({ address }) => address)
  return addresses.some(isBlockedAddress) ? 'blocked_address' : addresses
}
