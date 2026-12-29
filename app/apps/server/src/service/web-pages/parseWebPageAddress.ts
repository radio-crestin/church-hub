import dns from 'node:dns/promises'

import { isOwnHost } from './isOwnHost'
import type { WebPageError } from './types'

const LOOKUP_WITHIN_MS = 3_000

export type ParsedAddress =
  | { url: string; error?: undefined }
  | { url?: undefined; error: WebPageError }

/** An address as people type it: without its scheme, https is meant. */
function toUrl(text: string): URL | null {
  const typed = text.trim()
  const address = /^[a-z][a-z0-9+.-]*:\/\//i.test(typed)
    ? typed
    : `https://${typed}`
  try {
    const url = new URL(address)
    const isWeb = url.protocol === 'https:' || url.protocol === 'http:'
    // "summer camp" or "camp" is a search, not an address.
    const isHost = url.hostname.includes('.') || url.hostname.startsWith('[')
    if (!isWeb || (!isHost && !isOwnHost(url.hostname))) return null
    return url
  } catch {
    return null
  }
}

/** Whether a name leads to this computer (a site's own domain pointed here). */
async function leadsHere(hostname: string): Promise<boolean> {
  const lookup = dns.lookup(hostname, { all: true }).catch(() => [])
  const timeout = Bun.sleep(LOOKUP_WITHIN_MS).then(() => [])
  const addresses = await Promise.race([lookup, timeout])
  return addresses.some(({ address, family }) =>
    isOwnHost(family === 6 ? `[${address}]` : address),
  )
}

/** The web page an address names, or why it can't be shown. */
export async function parseWebPageAddress(
  text: string,
): Promise<ParsedAddress> {
  const url = toUrl(text)
  if (!url) return { error: 'address' }
  // A name and password in an address would be shown on every list.
  url.username = ''
  url.password = ''
  if (isOwnHost(url.hostname) || (await leadsHere(url.hostname))) {
    return { error: 'own' }
  }
  return { url: url.href }
}
