import { sharedScreenChannel } from './sharedScreenChannel'
import { shareRoomId } from './shareRoom'
import type { SharedScreen } from './types'
import { getSignalingBaseUrl } from '../signaling/signalingBaseUrl'
import { getPublicAppUrl } from '../sync/cloud/getPublicAppUrl'

/**
 * The one place a shared screen's link is built: the public web app's
 * viewer page, with where to find the screen in the fragment (never sent to
 * a server): its channel (`c`), the relay (`r`) and this PC's room for
 * direct viewers (`p`). Under a church's own address once it has one.
 */
export function sharedScreenUrl(share: SharedScreen): string {
  const fragment = new URLSearchParams({
    c: sharedScreenChannel(share.publishKey),
    r: getSignalingBaseUrl(),
    p: shareRoomId(),
  })
  return `${getPublicAppUrl()}/watch#${fragment}`
}
