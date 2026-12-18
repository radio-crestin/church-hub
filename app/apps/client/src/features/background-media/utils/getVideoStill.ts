import { captureVideoStill } from './captureVideoStill'

/**
 * How many videos' stills are kept. Each is a canvas the size of the video's
 * frame (8 MB for 1080p), so an unbounded cache grew with every background
 * the operator ever browsed; a page shows only a few at a time.
 */
export const MAX_VIDEO_STILLS = 12

/** The latest-used last (ids are content-unique). */
const stills = new Map<string, Promise<HTMLCanvasElement>>()

/**
 * A still frame of a background video, shared by every thumbnail showing it.
 *
 * Every `<video>` is a whole media player — its own download, decoder and
 * buffers, which WebKit keeps in the GPU process all of the app's windows
 * share, the projection's included. A filmstrip that gave each slide its own
 * paused `<video>` ran one player per slide for a single frame: 31 players and
 * ~1.6 GB in WebKit's GPU process for a 30-slide song over a 38 MB video. This
 * loads the video once, whatever the number of thumbnails.
 *
 * The least recently used still is dropped past MAX_VIDEO_STILLS. A failed
 * capture is forgotten, so a later thumbnail tries again.
 */
export function getVideoStill(src: string): Promise<HTMLCanvasElement> {
  const cached = stills.get(src)
  if (cached) {
    stills.delete(src)
    stills.set(src, cached)
    return cached
  }

  const still = captureVideoStill(src)
  stills.set(src, still)
  still.catch(() => {
    if (stills.get(src) === still) stills.delete(src)
  })
  while (stills.size > MAX_VIDEO_STILLS) {
    stills.delete(stills.keys().next().value as string)
  }
  return still
}
