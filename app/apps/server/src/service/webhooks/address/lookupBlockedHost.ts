import { lookup } from 'node:dns/promises'

import { isBlockedAddress } from './isBlockedAddress'

/**
 * Resolves the URL's host as the delivery will and refuses it when any of
 * its addresses is blocked (isBlockedAddress): a name that now points at
 * the metadata service (DNS rebinding) is caught before each delivery, not
 * only when the URL was saved. 'dns_not_found' when the name doesn't
 * resolve; null when it may be sent to.
 */
export async function lookupBlockedHost(
  url: URL,
): Promise<'dns_not_found' | 'blocked_address' | null> {
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const addresses = await lookup(host, { all: true }).catch(() => null)
  if (!addresses?.length) return 'dns_not_found'
  return addresses.some(({ address }) => isBlockedAddress(address))
    ? 'blocked_address'
    : null
}
