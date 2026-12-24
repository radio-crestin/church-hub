import { captureImageStill } from './captureImageStill'
import { captureVideoStill } from './captureVideoStill'
import { limitConcurrency } from './limitConcurrency'
import type { BackgroundMediaKind } from '../service'

/**
 * How many files' stills are kept. Each is a file of some 100 KB (a video's in
 * the desktop app a canvas, under 1 MB). Fewer than a church's media list and
 * the slides beside it would capture the same files over and over.
 */
export const MAX_MEDIA_STILLS = 100

/** Files loaded at once: a gallery of large ones must not hold up the page. */
const CAPTURES_AT_ONCE = 2

/** A small picture: its URL, or a canvas to copy when it can't be a file. */
export type MediaStillPicture = string | HTMLCanvasElement

const CAPTURE = { image: captureImageStill, video: captureVideoStill }

/** The latest-used last (ids are content-unique). */
const stills = new Map<string, MediaStillPicture>()
/** Asked for and not there yet, so no file is ever captured twice at once. */
const captures = new Map<string, Promise<MediaStillPicture>>()
const queued = limitConcurrency(CAPTURES_AT_ONCE)

/**
 * A small still of a background image or video (its first frame), shared by
 * every thumbnail showing it.
 *
 * Every `<video>` is a whole media player — its own download, decoder and
 * buffers, which WebKit keeps in the GPU process all of the app's windows
 * share, the projection's included. A filmstrip that gave each slide its own
 * paused `<video>` ran one player per slide for a single frame: 31 players and
 * ~1.6 GB in WebKit's GPU process for a 30-slide song over a 38 MB video.
 * A photo costs the same way: 33 MB decoded for a 4K one, however small it is
 * drawn. This loads each file once, whatever the number of thumbnails.
 *
 * The least recently used still is dropped past MAX_MEDIA_STILLS. A failed
 * capture is forgotten, so a later thumbnail tries again.
 */
export async function getMediaStill(
  kind: BackgroundMediaKind,
  src: string,
): Promise<MediaStillPicture> {
  const kept = stills.get(src)
  if (kept) {
    stills.delete(src)
    stills.set(src, kept)
    return kept
  }

  const running = captures.get(src)
  if (running) return running

  const capture = queued(() => CAPTURE[kind](src))
  captures.set(src, capture)
  try {
    const still = await capture
    keepStill(src, still)
    return still
  } finally {
    captures.delete(src)
  }
}

function keepStill(src: string, still: MediaStillPicture) {
  stills.set(src, still)
  if (stills.size <= MAX_MEDIA_STILLS) return
  const [oldSrc, old] = stills.entries().next().value as [
    string,
    MediaStillPicture,
  ]
  stills.delete(oldSrc)
  // One shown as it is (captureImageStill) isn't ours to free.
  if (typeof old === 'string' && old !== oldSrc) URL.revokeObjectURL(old)
}
