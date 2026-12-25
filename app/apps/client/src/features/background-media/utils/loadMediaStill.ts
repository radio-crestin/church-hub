import { captureImageStill } from './captureImageStill'
import { captureVideoStill } from './captureVideoStill'
import type { MediaStillPicture } from './getMediaStill'
import { resolveMediaUrl } from './resolveMediaUrl'
import { shrinkPhoto } from './shrinkPhoto'
import {
  type BackgroundMediaKind,
  fetchMedia,
  MediaProblemError,
} from '../service'
import { reachedDirectly } from '../service/reachedDirectly'

/** A gallery file, whose still the church PC makes and keeps. */
const GALLERY_FILE = /^\/api\/media\/backgrounds\/[^/]+$/
/** The church PC may be drawing it for the first time. */
const STILL_MS = 20_000
/** Without the PC's still, the file itself comes over. */
const FILE_MS = 60_000

/**
 * A small still of a stored image or video. The church PC makes a gallery
 * file's; where it has none (no FFmpeg, a church PC from before them, the
 * server in this browser, a theme's own background) the page draws it from
 * the file. Throws a MediaProblemError saying why there is none.
 */
export async function loadMediaStill(
  kind: BackgroundMediaKind,
  url: string,
): Promise<MediaStillPicture> {
  if (GALLERY_FILE.test(url)) {
    try {
      const signal = AbortSignal.timeout(STILL_MS)
      return URL.createObjectURL(await fetchMedia(`${url}/still`, { signal }))
    } catch (error) {
      const known = error instanceof MediaProblemError && error.problem
      if (known !== 'missing') throw error
    }
  }
  const src = resolveMediaUrl(url)
  if (src === url || reachedDirectly()) {
    return kind === 'image' ? captureImageStill(src) : captureVideoStill(src)
  }
  const file = await fetchMedia(url, { signal: AbortSignal.timeout(FILE_MS) })
  if (kind === 'image') return URL.createObjectURL(await shrinkPhoto(file))
  const fileUrl = URL.createObjectURL(file)
  try {
    return await captureVideoStill(fileUrl)
  } finally {
    URL.revokeObjectURL(fileUrl)
  }
}
