import { appAddressOfHubLink } from '~/features/app-links/service/appAddressOfHubLink'

/** The app's join page, with the invite (`/join#…`, `/join?church=<slug>#…`). */
const JOIN_PAGE = /^\/join[?#]/

/**
 * The app's page that joins with an invite (`https://hub.radiocrestin.ro/join#c=…`
 * or `/<slug>/join#t=…`), when that's what the link is; null for any other
 * link, such as a church computer's pairing link.
 */
export function inviteAddressOf(link: string): string | null {
  const address = appAddressOfHubLink(link)
  return address && JOIN_PAGE.test(address) ? address : null
}
