import { drawStill } from './drawStill'

/**
 * Loads a video once, draws its first frame into a canvas and lets the player
 * go (the element's source is dropped, which ends its download and frees its
 * decoder).
 *
 * `canplay` rather than `loadeddata` or `seeked`: WebKit reports both of those
 * for a VP9 WebM before a frame can be drawn, and the canvas stays black.
 *
 * The canvas is tainted for a cross-origin video (the packaged desktop app):
 * it can still be drawn onto other canvases, just never read back.
 */
export function captureVideoStill(src: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    const release = () => {
      video.removeAttribute('src')
      video.load()
    }

    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.addEventListener(
      'canplay',
      () => {
        const canvas = drawStill(video, video.videoWidth, video.videoHeight)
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
        reject(new Error(`Could not load ${src} (media error ${code})`))
      },
      { once: true },
    )
    video.src = src
  })
}
