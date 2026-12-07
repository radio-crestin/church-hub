import { getPublicAccess, getPublicShareId } from './publicAccessStore'
import { getLastPublish } from './publishPublicPage'
import type { PublicPageStatus } from './types'
import { getShare } from '../song-sources/shares/shareStore'
import { readChurchProfile } from '../sync/cloud/church-profile/readChurchProfile'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'

/** What the Public user may see, and how the church's page stands. */
export async function getPublicPageStatus(): Promise<PublicPageStatus> {
  const identity = await getCloudIdentity()
  const profile = identity ? readChurchProfile(identity) : null
  const shareId = getPublicShareId()
  const share = shareId ? getShare(shareId) : null
  const publish = getLastPublish()
  return {
    access: getPublicAccess(),
    pageUrl: profile?.pageUrl ?? null,
    connected: identity !== null,
    songCount: share?.lastSyncedAt ? share.songCount : null,
    lastPublishedAt: publish.publishedAt,
    lastError: publish.error ?? share?.lastError ?? null,
  }
}
