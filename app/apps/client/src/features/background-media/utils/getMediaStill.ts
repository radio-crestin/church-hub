import { captureImageStill } from './captureImageStill'
import { captureVideoStill } from './captureVideoStill'
import { limitConcurrency } from './limitConcurrency'
import type { BackgroundMediaKind } from '../service'

/**
 * How many files' stills are kept. Each is a file of some 100 KB (a video's in
 * the desktop app a canvas, under 1 MB): enough for a theme's nine slides and
 * the files on screen in the media picker.
 */
export const MAX_MEDIA_STILLS = 40

/** Files loaded at once: a gallery of large ones must not hold up the page. */
const CAPTURES_AT_ONCE = 2

/** A small picture: its URL, or a canvas to copy when it can't be a file. */
export type MediaStillPicture = string | HTMLCanvasElement

const CAPTURE = { image: captureImageStill, video: captureVideoStill }

/** The latest-used last (ids are content-unique). */
const stills = new Map<string, Promise<MediaStillPicture>>()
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
export function getMediaStill(
  kind: BackgroundMediaKind,
  src: string,
): Promise<MediaStillPicture> {
  const cached = stills.get(src)
  if (cached) {
    stills.delete(src)
    stills.set(src, cached)
    return cached
  }

  const still = queued(() => CAPTURE[kind](src))
  stills.set(src, still)
  still.catch(() => {
    if (stills.get(src) === still) stills.delete(src)
  })
  while (stills.size > MAX_MEDIA_STILLS) {
    const [oldSrc, old] = stills.entries().next().value as [
      string,
      Promise<MediaStillPicture>,
    ]
    stills.delete(oldSrc)
    old.then((picture) => freeStill(oldSrc, picture)).catch(() => {})
  }
  return still
}

/** Frees a still's file; one shown as it is (captureImageStill) isn't ours. */
function freeStill(src: string, still: MediaStillPicture) {
  if (typeof still === 'string' && still !== src) URL.revokeObjectURL(still)
}
