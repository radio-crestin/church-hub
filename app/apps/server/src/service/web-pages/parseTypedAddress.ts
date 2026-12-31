import { isIPv4 } from 'node:net'

import { googleSearch } from './googleSearch'
import { type ParsedAddress, parseWebPageAddress } from './parseWebPageAddress'

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i

/** Taken for an address, "3:16" would be the computer 0.0.0.3. */
function isJustNumbers(typed: string): boolean {
  const address = `https://${typed}`
  if (!URL.canParse(address)) return false
  const { hostname } = new URL(address)
  return isIPv4(hostname) && !typed.startsWith(hostname)
}

/**
 * Where what is typed above an open page leads, as in a browser: to the address
 * it is, else to a Google search for it.
 */
export async function parseTypedAddress(text: string): Promise<ParsedAddress> {
  const typed = text.trim()
  if (!typed || HAS_SCHEME.test(typed)) return parseWebPageAddress(typed)
  if (isJustNumbers(typed)) return { url: googleSearch(typed) }
  const parsed = await parseWebPageAddress(typed)
  return parsed.error === 'address' ? { url: googleSearch(typed) } : parsed
}
