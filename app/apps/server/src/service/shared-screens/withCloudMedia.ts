import { stat } from 'node:fs/promises'

import { getBackgroundMediaTypeById } from '../background-media/getBackgroundMediaTypeById'
import { resolveBackgroundMediaPath } from '../background-media/resolveBackgroundMediaPath'
import { publishesCloudVideos } from '../cloud-media/cloudMediaVideos'
import { hashMediaFile } from '../cloud-media/hashMediaFile'
import { getSignalingBaseUrl } from '../signaling/signalingBaseUrl'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'

const MEDIA_PATH = /^\/api\/media\/backgrounds\/([^/]+)$/
/** Videos up to this size are loaded ahead; larger ones stream as they play. */
const PRELOAD_VIDEO_BYTES = 8 * 1024 * 1024

interface CloudMedia {
  hash: string
  preload: boolean
}

/**
 * A gallery file's copy in the church's bucket (cloud-media publishes it),
 * by content hash; null when the PC doesn't publish it (no cloud sync, a
 * video it keeps).
 */
async function cloudMedia(id: string): Promise<CloudMedia | null> {
  const { kind } = getBackgroundMediaTypeById(id)
  const isVideo = kind === 'video'
  if (isVideo && !publishesCloudVideos()) return null
  const path = resolveBackgroundMediaPath(id)
  const info = await stat(path).catch(() => null)
  if (!info?.isFile()) return null
  const hash = await hashMediaFile(path, `${id}:${info.size}:${info.mtimeMs}`)
  return { hash, preload: !isVideo || info.size <= PRELOAD_VIDEO_BYTES }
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
 * `value` with its gallery files pointed at the relay's copy for this
 * shared screen (`<relay>/shared-screens/<channel>/media/<hash>`: by
 * content, so a viewer never loads one twice), the ones to load ahead, and
 * the church's bucket object of each (`keys`), which the PC names to the
 * relay. The bucket's address never goes in: its path is the read
 * capability for the whole church, and a shared screen's link is public.
 * Files that aren't published keep the PC's path, which a viewer can't
 * load: the screen's colour shows instead.
 */
export async function withCloudMedia<T>(
  value: T,
  channel: string,
): Promise<{ value: T; preload: string[]; keys: Map<string, string> }> {
  const ids = mediaIds(value)
  const keys = new Map<string, string>()
  const identity = ids.size > 0 ? await getCloudIdentity() : null
  const prefix = identity?.readUrl.match(/(churches\/[^/]+)\/?$/)?.[1]
  if (!prefix) return { value, preload: [], keys }
  const base = `${getSignalingBaseUrl()}/shared-screens/${channel}/media`
  const urls = new Map<string, string>()
  const preload: string[] = []
  for (const id of ids) {
    const media = await cloudMedia(id)
    if (!media) continue
    const url = `${base}/${media.hash}`
    urls.set(id, url)
    keys.set(media.hash, `${prefix}/media/${media.hash}`)
    if (media.preload) preload.push(url)
  }
  return { value: replaceMedia(value, urls) as T, preload, keys }
}
