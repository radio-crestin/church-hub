import { sharedScreenChannel } from './sharedScreenChannel'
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
 * (`<web app>/<slug>/watch`), with the screen's channel in the fragment
 * (never sent to a server): `#c=<channel>`, plus `&r=<relay>` when the relay
 * isn't the hub's. Viewers read this PC's room from the snapshots.
 */
export async function sharedScreenUrl(share: SharedScreen): Promise<string> {
  const fragment = new URLSearchParams({ c: sharedScreenChannel(share) })
  const relay = getSignalingBaseUrl()
  if (relay !== DEFAULT_BACKEND_URL) fragment.set('r', relay)
  const slug = churchAddress(await getCloudIdentity())
  const page = slug
    ? churchPageUrl(slug, 'watch')
    : `${getPublicAppUrl()}/watch`
  return `${page}#${fragment}`
}
