import { findLocalBackgroundMedia } from './findLocalBackgroundMedia'
import { getBackgroundMediaTypeById } from './getBackgroundMediaTypeById'
import { serveCloudMedia } from './serveCloudMedia'
import { serveMediaFile } from './serveMediaFile'
import { findCloudMedia } from '../cloud-media/findCloudMedia'

/**
 * Serves a gallery file: this computer's copy (Range aware, see
 * serveMediaFile), else the church's copy, read from its bucket and passed
 * on (serveCloudMedia): never a redirect, which would hand out the
 * church's secret path. A file neither has is 404 `media_unavailable`.
 * Throws BackgroundMediaError 400 for a malformed id.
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
  if (cloud) return serveCloudMedia(id, cloud, rangeHeader, headOnly)
  return new Response(
    JSON.stringify({
      error: 'This file is not in the gallery',
      code: 'media_unavailable',
    }),
    { status: 404, headers: { 'Content-Type': 'application/json' } },
  )
}
