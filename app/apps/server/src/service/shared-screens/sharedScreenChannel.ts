import { createHash } from 'node:crypto'

import type { SharedScreen } from './types'

/**
 * The channel a share's publish key opens on the relay, as the relay works
 * it out (churchhub-backend sharedScreens): "v2" + the first 22 characters
 * of base64url(SHA-256 of the key), 128 bits for a short link; "v1" + all
 * 43 for a link made before them. It is the public part: the viewers' link
 * holds it, never the key.
 */
export function sharedScreenChannel(
  share: Pick<SharedScreen, 'publishKey' | 'channelVersion'>,
): string {
  const hash = createHash('sha256').update(share.publishKey).digest('base64url')
  return share.channelVersion === 2 ? `v2${hash.slice(0, 22)}` : `v1${hash}`
}
