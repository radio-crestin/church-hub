import { createLogger } from '~/utils/logger'

const logger = createLogger('church-videos:player')

const HLS_TYPE = 'application/vnd.apple.mpegurl'
/** Between two tries of a video that can't be read (its livestream just started). */
const RETRY_MS = 3_000

export interface AttachedStream {
  detach: () => void
  /** Where "live" plays now, in the video's own seconds. */
  livePosition: () => number
}

interface StreamEvents {
  /** The video can't be read now; it is tried again until it can. */
  onWaiting: () => void
  /** It can be read (again). */
  onReady: () => void
}

/** The end of what can be played. */
export const seekableEnd = (video: HTMLVideoElement) =>
  video.seekable.length > 0
    ? video.seekable.end(video.seekable.length - 1)
    : video.duration || 0

/**
 * Safari plays HLS itself, with AirPlay and the phone's own full screen.
 * Other browsers that say they do (Chrome) play it worse than hls.js.
 */
const playsNatively = (video: HTMLVideoElement) =>
  'webkitSetPresentationMode' in video && video.canPlayType(HLS_TYPE) !== ''

/** Safari's own player on the stream. */
function attachNatively(
  video: HTMLVideoElement,
  hlsUrl: string,
  { onWaiting, onReady }: StreamEvents,
): AttachedStream {
  let retry: ReturnType<typeof setTimeout> | undefined
  const onError = () => {
    onWaiting()
    clearTimeout(retry)
    retry = setTimeout(() => {
      video.src = hlsUrl
    }, RETRY_MS)
  }
  video.addEventListener('error', onError)
  video.addEventListener('loadedmetadata', onReady)
  video.src = hlsUrl
  return {
    livePosition: () => seekableEnd(video),
    detach: () => {
      clearTimeout(retry)
      video.removeEventListener('error', onError)
      video.removeEventListener('loadedmetadata', onReady)
      video.removeAttribute('src')
      video.load()
    },
  }
}

/** hls.js on the stream, its code loaded with the first video shown. */
async function attachWithHlsJs(
  video: HTMLVideoElement,
  hlsUrl: string,
  { onWaiting, onReady }: StreamEvents,
): Promise<AttachedStream> {
  const { default: Hls } = await import('hls.js')
  // A service lasts hours: what was already watched is let go.
  const hls = new Hls({ backBufferLength: 90, autoStartLoad: false })
  // The player draws the subtitles itself (useCaptions).
  hls.subtitleDisplay = false
  let retry: ReturnType<typeof setTimeout> | undefined
  // Nothing of the video downloads before it plays: an embed nobody
  // presses costs its page the picture only.
  const load = () => hls.startLoad()
  video.addEventListener('play', load, { once: true })
  hls.on(Hls.Events.MANIFEST_PARSED, () => {
    onReady()
    if (!video.paused) load()
  })
  hls.on(Hls.Events.FRAG_BUFFERED, onReady)
  hls.on(Hls.Events.ERROR, (_, error) => {
    if (!error.fatal) return
    logger.debug('The video stopped', error.type, error.details)
    if (error.type === Hls.ErrorTypes.MEDIA_ERROR)
      return hls.recoverMediaError()
    onWaiting()
    clearTimeout(retry)
    retry = setTimeout(() => {
      // Read from its start only when it never could be.
      if (hls.levels.length === 0) hls.loadSource(hlsUrl)
      else load()
    }, RETRY_MS)
  })
  hls.loadSource(hlsUrl)
  hls.attachMedia(video)
  return {
    livePosition: () => hls.liveSyncPosition ?? seekableEnd(video),
    detach: () => {
      clearTimeout(retry)
      video.removeEventListener('play', load)
      hls.destroy()
    },
  }
}

/** Plays an HLS address in a video element, in any browser. */
export async function attachStream(
  video: HTMLVideoElement,
  hlsUrl: string,
  events: StreamEvents,
): Promise<AttachedStream> {
  return playsNatively(video)
    ? attachNatively(video, hlsUrl, events)
    : attachWithHlsJs(video, hlsUrl, events)
}
