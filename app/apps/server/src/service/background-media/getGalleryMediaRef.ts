import { BackgroundMediaError } from './BackgroundMediaError'
import { BACKGROUND_MEDIA_URL_PREFIX } from './constants'
import { findLocalBackgroundMedia } from './findLocalBackgroundMedia'
import { getBackgroundMediaTypeById } from './getBackgroundMediaTypeById'
import type { BackgroundMediaKind } from './types'
import { findCloudMedia } from '../cloud-media/findCloudMedia'

/**
 * A gallery file of the given kind, by id, as the screens load it (from
 * this computer or the church's storage). Throws a 400 for a malformed id
 * or another kind, and a 404 for a file neither has.
 */
export async function getGalleryMediaRef(
  mediaId: unknown,
  kind: BackgroundMediaKind,
): Promise<{ mediaId: string; url: string }> {
  if (typeof mediaId !== 'string') {
    throw new BackgroundMediaError(400, 'mediaId is required')
  }
  const path = await findLocalBackgroundMedia(mediaId)
  if (getBackgroundMediaTypeById(mediaId).kind !== kind) {
    throw new BackgroundMediaError(400, `The file is not a ${kind}`)
  }
  if (!path && !(await findCloudMedia(mediaId))) {
    throw new BackgroundMediaError(404, 'Background media not found')
  }
  return { mediaId, url: `${BACKGROUND_MEDIA_URL_PREFIX}/${mediaId}` }
}
