import { sharedScreenChannel } from './sharedScreenChannel'
import { shareRoomId } from './shareRoom'
import type { SharedScreen } from './types'
import { getSignalingBaseUrl } from '../signaling/signalingBaseUrl'
import { churchPageUrl } from '../sync/cloud/church-profile/churchPageUrl'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'
import { getPublicAppUrl } from '../sync/cloud/getPublicAppUrl'

/**
 * The one place a shared screen's link is built: the public web app's
 * viewer page, under the church's own address once it has one
 * (`<web app>/<slug>/watch`), with where to find the screen in the fragment
 * (never sent to a server): its channel (`c`), the relay (`r`) and this
 * PC's room for direct viewers (`p`).
 */
export async function sharedScreenUrl(share: SharedScreen): Promise<string> {
  const fragment = new URLSearchParams({
    c: sharedScreenChannel(share.publishKey),
    r: getSignalingBaseUrl(),
    p: shareRoomId(),
  })
  const slug = (await getCloudIdentity())?.churchSlug
  const page = slug
    ? churchPageUrl(slug, 'watch')
    : `${getPublicAppUrl()}/watch`
  return `${page}#${fragment}`
}
