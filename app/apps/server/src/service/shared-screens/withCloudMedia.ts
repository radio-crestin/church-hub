import { findCloudMedia } from '../cloud-media/findCloudMedia'
import { getSignalingBaseUrl } from '../signaling/signalingBaseUrl'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'

const MEDIA_PATH = /^\/api\/media\/backgrounds\/([^/]+)$/
/** Videos up to this size are loaded ahead; larger ones stream as they play. */
const PRELOAD_VIDEO_BYTES = 8 * 1024 * 1024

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
 * shared screen (`/shared-screens/<channel>/media/<hash>`: by content, so a
 * viewer never loads one twice, and without the church's secret path), the
 * ones to load ahead, and the church's bucket object of each, for the PC to
 * name to the relay (`keys`). Files the church's storage doesn't have (yet)
 * keep the PC's path, which a viewer can't load: the screen's colour shows
 * instead.
 */
export async function withCloudMedia<T>(
  value: T,
  channel: string,
): Promise<{ value: T; preload: string[]; keys: Map<string, string> }> {
  const ids = mediaIds(value)
  const keys = new Map<string, string>()
  const identity = ids.size > 0 ? await getCloudIdentity() : null
  if (!identity) return { value, preload: [], keys }
  const base = `${getSignalingBaseUrl()}/shared-screens/${channel}/media`
  const urls = new Map<string, string>()
  const preload: string[] = []
  for (const id of ids) {
    const media = await findCloudMedia(id)
    if (!media) continue
    const url = `${base}/${media.hash}`
    urls.set(id, url)
    keys.set(media.hash, media.key)
    if (!media.type.startsWith('video/') || media.size <= PRELOAD_VIDEO_BYTES) {
      preload.push(url)
    }
  }
  return { value: replaceMedia(value, urls) as T, preload, keys }
}
