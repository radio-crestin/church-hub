import { findLocalBackgroundMedia } from './findLocalBackgroundMedia'
import { getBackgroundMediaTypeById } from './getBackgroundMediaTypeById'
import { serveMediaFile } from './serveMediaFile'
import { findCloudMedia } from '../cloud-media/findCloudMedia'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

/**
 * Serves a gallery file: this computer's copy (Range aware, see
 * serveMediaFile), else a redirect to its copy in the church's bucket,
 * which the page loads itself (by content hash, cached for good). A file
 * neither has is 404 `media_unavailable`. Throws BackgroundMediaError 400
 * for a malformed id.
 */
export async function serveBackgroundMedia(
  id: string,
  rangeHeader: string | null,
  headOnly: boolean,
): Promise<Response> {
  const path = await findLocalBackgroundMedia(id)
  const { mimeType } = getBackgroundMediaTypeById(id)
  if (path) return serveMediaFile(path, mimeType, rangeHeader, headOnly)
  const cloud = await findCloudMedia(id)
  if (!cloud) {
    return json(404, {
      error: 'This file is not in the gallery',
      code: 'media_unavailable',
    })
  }
  return new Response(null, {
    status: 307,
    headers: { Location: cloud.url, 'X-Media-Type': cloud.type },
  })
}
