import { churchHubBackendUrl } from '~/features/app-links/service/churchHubBackendUrl'
import { CURRENT_BACKEND_URL } from '~/features/public-app/service/currentBackendUrl'
import {
  isShortJoinLink,
  type JoinLink,
  type ShortJoinLink,
} from '~/features/public-app/service/parseJoinLink'

/**
 * A join link read through Church Hub's own backends only: a sync service
 * or relay it names elsewhere gives way to this build's (the same backend,
 * for its older hosts), so the phone's HTTP client never goes anywhere else.
 */
export function trustedJoinLink(
  link: JoinLink | ShortJoinLink,
): JoinLink | ShortJoinLink {
  const serviceUrl = churchHubBackendUrl(link.serviceUrl) ?? CURRENT_BACKEND_URL
  if (isShortJoinLink(link)) return { ...link, serviceUrl }
  const relayUrl = churchHubBackendUrl(link.relayUrl) ?? CURRENT_BACKEND_URL
  return { ...link, serviceUrl, relayUrl }
}
