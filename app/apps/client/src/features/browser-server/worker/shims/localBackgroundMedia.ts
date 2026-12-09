/**
 * The gallery files a computer keeps (service/background-media's
 * listLocalBackgroundMedia, findLocalBackgroundMedia,
 * deleteLocalBackgroundMedia) in the browser build: none. The browser
 * keeps no copies; the church's storage has them all (cloud-media).
 */
import { BackgroundMediaError } from '../../../../../../server/src/service/background-media/BackgroundMediaError'
import { BACKGROUND_MEDIA_ID_REGEX } from '../../../../../../server/src/service/background-media/constants'
import type { BackgroundMedia } from '../../../../../../server/src/service/background-media/types'

function checkId(id: string): void {
  if (!BACKGROUND_MEDIA_ID_REGEX.test(id)) {
    throw new BackgroundMediaError(400, 'Invalid background media id')
  }
}

export async function listLocalBackgroundMedia(): Promise<BackgroundMedia[]> {
  return []
}

export async function findLocalBackgroundMedia(id: string): Promise<null> {
  checkId(id)
  return null
}

export async function deleteLocalBackgroundMedia(id: string): Promise<false> {
  checkId(id)
  return false
}
