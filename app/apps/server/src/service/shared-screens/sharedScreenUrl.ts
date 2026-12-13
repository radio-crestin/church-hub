import { sharedScreenChannel } from './sharedScreenChannel'
import { shareRoomId } from './shareRoom'
import type { SharedScreen } from './types'
import { DEFAULT_BACKEND_URL } from '../backend/defaultBackendUrl'
import { getSignalingBaseUrl } from '../signaling/signalingBaseUrl'
import { churchPageUrl } from '../sync/cloud/church-profile/churchPageUrl'
import { churchAddress } from '../sync/cloud/churchAddress'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'
import { getPublicAppUrl } from '../sync/cloud/getPublicAppUrl'

/**
 * The one place a shared screen's link is built: the public web app's
 * viewer page, under the church's address once it has one
 * (`<web app>/<slug>/watch`), with where to find the screen in the fragment
 * (never sent to a server), in the form its channel's viewers read:
 * - a short channel (v2): `#c=<channel>`, plus `&r=<relay>` when the relay
 *   isn't the hub's; viewers read this PC's room from the snapshots;
 * - a v1 channel: `#c=<channel>&r=<relay>&p=<room>`, which every web app
 *   opens, those before short links too (relayTakesShortChannel).
 */
export async function sharedScreenUrl(share: SharedScreen): Promise<string> {
  const relay = getSignalingBaseUrl()
  const fragment = new URLSearchParams({ c: sharedScreenChannel(share) })
  if (share.channelVersion !== 2) {
    fragment.set('r', relay)
    fragment.set('p', shareRoomId())
  } else if (relay !== DEFAULT_BACKEND_URL) fragment.set('r', relay)
  const slug = churchAddress(await getCloudIdentity())
  const page = slug
    ? churchPageUrl(slug, 'watch')
    : `${getPublicAppUrl()}/watch`
  return `${page}#${fragment}`
}
