import { addressesOf } from './addressesOf'
import { isOwnHost } from './isOwnHost'

/**
 * Whether a URL's hostname is this computer, by its name or by where that name
 * leads (a site's own domain pointed here). One that says nothing in time is
 * let go on: the desktop app checks what a page really connects to.
 */
export async function leadsHere(hostname: string): Promise<boolean> {
  return isOwnHost(hostname) || (await addressesOf(hostname)).some(isOwnHost)
}
