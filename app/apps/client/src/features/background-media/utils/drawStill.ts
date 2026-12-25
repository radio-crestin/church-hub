/** Widest still kept: thumbnails are far smaller. */
const STILL_MAX_WIDTH = 640

/** Draws an image or a video frame on a canvas, at most STILL_MAX_WIDTH wide. */
export function drawStill<T extends HTMLCanvasElement | OffscreenCanvas>(
  canvas: T,
  source: HTMLVideoElement | ImageBitmap,
  width: number,
  height: number,
): T {
  const scale = Math.min(1, STILL_MAX_WIDTH / (width || 1))
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const context = canvas.getContext('2d') as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null
  if (context) {
    context.imageSmoothingQuality = 'high'
    context.drawImage(source, 0, 0, canvas.width, canvas.height)
  }
  return canvas
}
