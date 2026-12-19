/**
 * The gallery files a computer keeps (service/background-media's
 * listLocalBackgroundMedia, findLocalBackgroundMedia,
 * deleteLocalBackgroundMedia) in the browser build: only the built-in
 * ones the web app ships (defaultBackgroundsBuild.ts), whose "path" is
 * their URL (serveMediaFile.ts). The church's storage has every other
 * file (cloud-media). A built-in file can't be deleted here; deleting it
 * from the gallery is remembered by the church's storage instead. A file
 * deleted while the screens show it is taken off them, as on the PC.
 */
import defaultBackgrounds from 'virtual:default-backgrounds'
import { BackgroundMediaError } from '../../../../../../server/src/service/background-media/BackgroundMediaError'
import { BACKGROUND_MEDIA_ID_REGEX } from '../../../../../../server/src/service/background-media/constants'
import { toBackgroundMedia } from '../../../../../../server/src/service/background-media/toBackgroundMedia'
import type { BackgroundMedia } from '../../../../../../server/src/service/background-media/types'
import { takeDownDeletedMedia } from '../../../../../../server/src/service/presentation/takeDownDeletedMedia'

function checkId(id: string): void {
  if (!BACKGROUND_MEDIA_ID_REGEX.test(id)) {
    throw new BackgroundMediaError(400, 'Invalid background media id')
  }
}

export async function listLocalBackgroundMedia(): Promise<BackgroundMedia[]> {
  return Object.entries(defaultBackgrounds).map(([id, file]) =>
    toBackgroundMedia(id, file.size, file.addedAt),
  )
}

export async function findLocalBackgroundMedia(
  id: string,
): Promise<string | null> {
  checkId(id)
  return defaultBackgrounds[id]?.url ?? null
}

export async function deleteLocalBackgroundMedia(id: string): Promise<false> {
  checkId(id)
  takeDownDeletedMedia(id)
  return false
}
