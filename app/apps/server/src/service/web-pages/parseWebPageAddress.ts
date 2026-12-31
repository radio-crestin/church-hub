import { isOwnHost } from './isOwnHost'
import { leadsHere } from './leadsHere'
import type { WebPageError } from './types'
import { withoutSignIn } from './withoutSignIn'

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
    // "summer camp", "camp" or "camp." is a search, not an address.
    const isHost =
      /[^.]\.[^.]/.test(url.hostname) || url.hostname.startsWith('[')
    if (!isWeb || (!isHost && !isOwnHost(url.hostname))) return null
    return url
  } catch {
    return null
  }
}

/** The web page an address names, or why it can't be shown. */
export async function parseWebPageAddress(
  text: string,
): Promise<ParsedAddress> {
  const typed = toUrl(text)
  if (!typed) return { error: 'address' }
  const url = withoutSignIn(typed)
  if (await leadsHere(url.hostname)) return { error: 'own' }
  return { url: url.href }
}
