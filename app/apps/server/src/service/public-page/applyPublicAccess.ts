import {
  getPublicShareId,
  savePublicAccess,
  setPublicShareId,
} from './publicAccessStore'
import { publishPublicPage } from './publishPublicPage'
import type { PublicAccess } from './types'
import { deleteShare } from '../song-sources/shares/deleteShare'
import { saveShare } from '../song-sources/shares/saveShare'
import { getShare } from '../song-sources/shares/shareStore'
import { readChurchProfile } from '../sync/cloud/church-profile/readChurchProfile'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'

/**
 * Creates or changes the share that publishes the public songs: a share
 * like any other, which updates when the songs change.
 */
async function saveSongsShare(
  songs: NonNullable<PublicAccess['songs']>,
  shareId: number | undefined,
): Promise<void> {
  const identity = await getCloudIdentity()
  const profile = identity ? readChurchProfile(identity) : null
  if (!profile) return
  const saved = await saveShare(
    {
      name: profile.name,
      publisher: profile.name,
      categoryIds: songs.categoryIds,
      songIds: [],
      listed: false,
    },
    shareId,
  )
  setPublicShareId(saved?.id ?? null)
}

/**
 * Saves what the Public user may see and publishes the church's page
 * with it. Taking the songs away takes them off the page first, then
 * deletes their share (its files with it).
 */
export async function applyPublicAccess(access: PublicAccess): Promise<void> {
  savePublicAccess(access)
  const shareId = getPublicShareId()
  const share = shareId ? getShare(shareId) : null
  if (access.songs) {
    await saveSongsShare(access.songs, share?.id)
    await publishPublicPage({ force: true })
    return
  }
  setPublicShareId(null)
  await publishPublicPage({ force: true })
  if (share) await deleteShare(share.id)
}
