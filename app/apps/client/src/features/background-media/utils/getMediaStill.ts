import { limitConcurrency } from './limitConcurrency'
import { loadMediaStill } from './loadMediaStill'
import type { BackgroundMediaKind } from '../service'

/**
 * How many files' stills are kept. Each is a file of some 50 KB. Fewer than a
 * church's gallery and the slides beside it would load the same ones over
 * and over.
 */
const MAX_MEDIA_STILLS = 400

/**
 * Stills loaded at once: a browser opens six connections to the church PC,
 * and the rest of the app (the slides, the menu) needs its own.
 */
const LOADS_AT_ONCE = 3

/** A small picture: its URL, or a canvas to copy when it can't be a file. */
export type MediaStillPicture = string | HTMLCanvasElement

interface KeptStill {
  picture: MediaStillPicture
  /**
   * The picture, loaded: while it is kept, every `<img>` of the same URL is
   * this one picture to the browser. Otherwise each page opened again had its
   * own, decoded and kept anew: 4 MB more with every visit to the Gallery.
   */
  loaded?: HTMLImageElement
}

/** The latest-used last (ids are content-unique). */
const stills = new Map<string, KeptStill>()
/** Asked for and not there yet, so no still is ever loaded twice at once. */
const loads = new Map<string, Promise<MediaStillPicture>>()
const queued = limitConcurrency(LOADS_AT_ONCE)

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
 * drawn. This loads one small picture (loadMediaStill), whatever the number
 * of thumbnails.
 *
 * The least recently used still is dropped past MAX_MEDIA_STILLS. A failed
 * load is forgotten, so a later thumbnail tries again.
 */
export async function getMediaStill(
  kind: BackgroundMediaKind,
  url: string,
): Promise<MediaStillPicture> {
  const kept = stills.get(url)
  if (kept) {
    stills.delete(url)
    stills.set(url, kept)
    return kept.picture
  }

  const running = loads.get(url)
  if (running) return running

  const load = queued(() => loadMediaStill(kind, url))
  loads.set(url, load)
  try {
    const still = await load
    keepStill(url, still)
    return still
  } finally {
    loads.delete(url)
  }
}

function keepStill(url: string, picture: MediaStillPicture) {
  const kept: KeptStill = { picture }
  if (typeof picture === 'string') {
    kept.loaded = new Image()
    kept.loaded.src = picture
  }
  stills.set(url, kept)
  if (stills.size <= MAX_MEDIA_STILLS) return
  const [oldUrl, { picture: old }] = stills.entries().next().value as [
    string,
    KeptStill,
  ]
  stills.delete(oldUrl)
  // Nothing to free for one shown as it is (captureImageStill): no blob.
  if (typeof old === 'string') URL.revokeObjectURL(old)
}
