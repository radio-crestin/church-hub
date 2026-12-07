import { stat } from 'node:fs/promises'

import { getBackgroundMediaTypeById } from '../background-media/getBackgroundMediaTypeById'
import { resolveBackgroundMediaPath } from '../background-media/resolveBackgroundMediaPath'
import { publishesCloudVideos } from '../cloud-media/cloudMediaVideos'
import { hashMediaFile } from '../cloud-media/hashMediaFile'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'

const MEDIA_PATH = /^\/api\/media\/backgrounds\/([^/]+)$/
/** Videos up to this size are loaded ahead; larger ones stream as they play. */
const PRELOAD_VIDEO_BYTES = 8 * 1024 * 1024

interface CloudMedia {
  url: string
  preload: boolean
}

/**
 * A gallery file's copy in the church's bucket (cloud-media publishes it),
 * which a viewer away from the church loads itself; null when the PC
 * doesn't publish it (no cloud sync, a video it keeps).
 */
async function cloudMedia(
  readUrl: string,
  id: string,
): Promise<CloudMedia | null> {
  const { kind } = getBackgroundMediaTypeById(id)
  const isVideo = kind === 'video'
  if (isVideo && !publishesCloudVideos()) return null
  const path = resolveBackgroundMediaPath(id)
  const info = await stat(path).catch(() => null)
  if (!info?.isFile()) return null
  const hash = await hashMediaFile(path, `${id}:${info.size}:${info.mtimeMs}`)
  return {
    url: `${readUrl}/media/${hash}`,
    preload: !isVideo || info.size <= PRELOAD_VIDEO_BYTES,
  }
}

/** Every gallery path (`/api/media/backgrounds/<id>`) anywhere in `value`. */
function mediaIds(value: unknown, found = new Set<string>()): Set<string> {
  if (typeof value === 'string') {
    const id = value.match(MEDIA_PATH)?.[1]
    if (id) found.add(id)
  } else if (value && typeof value === 'object') {
    for (const item of Object.values(value)) mediaIds(item, found)
  }
  return found
}

function replaceMedia(value: unknown, urls: Map<string, string>): unknown {
  if (typeof value === 'string') {
    const id = value.match(MEDIA_PATH)?.[1]
    return (id && urls.get(id)) ?? value
  }
  if (Array.isArray(value)) return value.map((item) => replaceMedia(item, urls))
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        replaceMedia(item, urls),
      ]),
    )
  }
  return value
}

/**
 * `value` with its gallery files pointed at their copies in the church's
 * bucket (by content hash: a viewer never loads one twice), and the ones
 * to load ahead. Files that aren't published keep the PC's path, which a
 * viewer can't load: the screen's colour shows instead.
 */
export async function withCloudMedia<T>(
  value: T,
): Promise<{ value: T; preload: string[] }> {
  const ids = mediaIds(value)
  const identity = ids.size > 0 ? await getCloudIdentity() : null
  if (!identity) return { value, preload: [] }
  const urls = new Map<string, string>()
  const preload: string[] = []
  for (const id of ids) {
    const media = await cloudMedia(identity.readUrl, id)
    if (!media) continue
    urls.set(id, media.url)
    if (media.preload) preload.push(media.url)
  }
  return { value: replaceMedia(value, urls) as T, preload }
}
