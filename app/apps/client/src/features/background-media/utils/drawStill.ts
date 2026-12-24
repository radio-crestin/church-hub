/** Widest still kept: thumbnails are far smaller, and a frame costs w×h×4 bytes. */
export const STILL_MAX_WIDTH = 640

/** A loaded image or video frame as a canvas at most STILL_MAX_WIDTH wide. */
export function drawStill(
  source: HTMLImageElement | HTMLVideoElement | ImageBitmap,
  width: number,
  height: number,
): HTMLCanvasElement {
  const scale = Math.min(1, STILL_MAX_WIDTH / (width || 1))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const context = canvas.getContext('2d')
  if (context) {
    context.imageSmoothingQuality = 'high'
    context.drawImage(source, 0, 0, canvas.width, canvas.height)
  }
  return canvas
}
