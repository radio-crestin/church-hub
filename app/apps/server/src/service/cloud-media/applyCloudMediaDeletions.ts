import type { CloudMediaIndex } from './types'
import { BACKGROUND_MEDIA_ID_REGEX } from '../background-media/constants'
import { deleteLocalBackgroundMedia } from '../background-media/deleteLocalBackgroundMedia'

/** Deletes this PC's copies of the files deleted from the gallery elsewhere. */
export async function applyCloudMediaDeletions(
  index: CloudMediaIndex,
): Promise<void> {
  for (const id of Object.keys(index.deleted)) {
    if (BACKGROUND_MEDIA_ID_REGEX.test(id)) await deleteLocalBackgroundMedia(id)
  }
}
