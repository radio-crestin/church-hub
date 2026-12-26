import { drawStill } from './drawStill'
import { STILL_FILE } from './stillFile'
import { MediaProblemError } from '../service'

/** After this the video is let go: one that never answers holds a connection. */
const TIMEOUT_MS = 10_000

/**
 * Loads a video once, draws its first frame into a canvas and lets the player
 * go (the element's source is dropped, which ends its download and frees its
 * decoder).
 *
 * `canplay` rather than `loadeddata` or `seeked`: WebKit reports both of those
 * for a VP9 WebM before a frame can be drawn, and the canvas stays black.
 *
 * Its URL, or the canvas itself for a cross-origin video (the packaged desktop
 * app): that one is tainted, so it can be drawn onto other canvases but never
 * made into a file.
 */
export async function captureVideoStill(
  src: string,
): Promise<string | HTMLCanvasElement> {
  const frame = await captureFrame(src)
  if (new URL(src, window.location.href).origin !== window.location.origin) {
    return frame
  }
  return new Promise((resolve) => {
    frame.toBlob(
      (file) => resolve(file ? URL.createObjectURL(file) : frame),
      STILL_FILE.type,
      STILL_FILE.quality,
    )
  })
}

function captureFrame(src: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    const release = () => {
      clearTimeout(late)
      video.removeAttribute('src')
      video.load()
    }
    const late = setTimeout(() => {
      release()
      reject(new MediaProblemError('offline', `${src} did not load in time`))
    }, TIMEOUT_MS)

    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.addEventListener(
      'canplay',
      () => {
        const canvas = drawStill(
          document.createElement('canvas'),
          video,
          video.videoWidth,
          video.videoHeight,
        )
        release()
        resolve(canvas)
      },
      { once: true },
    )
    video.addEventListener(
      'error',
      () => {
        const code = video.error?.code
        release()
        reject(
          new MediaProblemError(
            code === MediaError.MEDIA_ERR_NETWORK ? 'offline' : 'unsupported',
            `Could not load ${src} (media error ${code})`,
          ),
        )
      },
      { once: true },
    )
    video.src = src
  })
}
