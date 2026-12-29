import dns from 'node:dns/promises'

import { isOwnHost } from './isOwnHost'

const LOOKUP_WITHIN_MS = 3_000
/** The e2e servers reach no network: there a `here.` name leads to this computer. */
const IS_TEST = process.env.CHURCH_HUB_TEST_WEB_PAGES === 'true'

async function lookUp(hostname: string) {
  if (IS_TEST && hostname.startsWith('here.')) {
    return [{ address: '127.0.0.1', family: 4 }]
  }
  return dns.lookup(hostname, { all: true })
}

/**
 * Whether a URL's hostname is this computer, by its name or by where that name
 * leads (a site's own domain pointed here). One that says nothing in time is
 * let go on: the desktop app checks what a page really connects to.
 */
export async function leadsHere(hostname: string): Promise<boolean> {
  if (isOwnHost(hostname)) return true
  const lookup = lookUp(hostname).catch(() => [])
  const timeout = Bun.sleep(LOOKUP_WITHIN_MS).then(() => [])
  const addresses = await Promise.race([lookup, timeout])
  return addresses.some(({ address, family }) =>
    isOwnHost(family === 6 ? `[${address}]` : address),
  )
}
