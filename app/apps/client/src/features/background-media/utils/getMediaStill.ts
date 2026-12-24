import { captureImageStill } from './captureImageStill'
import { captureVideoStill } from './captureVideoStill'
import { limitConcurrency } from './limitConcurrency'
import type { BackgroundMediaKind } from '../service'

/**
 * How many files' stills are kept. Each is a canvas at most STILL_MAX_WIDTH
 * wide (under 1 MB), so this bounds them at some 40 MB: enough for a theme's
 * nine slides and the files on screen in the media picker.
 */
export const MAX_MEDIA_STILLS = 40

/** Files loaded at once: a gallery of large ones must not hold up the page. */
const CAPTURES_AT_ONCE = 2

const CAPTURE = { image: captureImageStill, video: captureVideoStill }

/** The latest-used last (ids are content-unique). */
const stills = new Map<string, Promise<HTMLCanvasElement>>()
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
): Promise<HTMLCanvasElement> {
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
    stills.delete(stills.keys().next().value as string)
  }
  return still
}
