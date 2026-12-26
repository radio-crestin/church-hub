import { drawAnnotations } from './drawAnnotations'
import { blobToDataUrl } from '../capture/blobToDataUrl'
import type { Annotation } from '../types'

const JPEG_QUALITY = 0.85

/** Flattens the picture, the drawing and the notes into one JPEG data URL. */
export async function renderAnnotatedScreenshot(
  screenshot: HTMLCanvasElement,
  annotations: Annotation[],
): Promise<string> {
  const output = document.createElement('canvas')
  output.width = screenshot.width
  output.height = screenshot.height
  const context = output.getContext('2d')
  if (!context) throw new Error('No 2D canvas to draw the picture on')
  context.drawImage(screenshot, 0, 0)
  drawAnnotations(context, annotations)
  // Compressed off the main thread, unlike toDataURL.
  const jpeg = await new Promise<Blob | null>((resolve) =>
    output.toBlob(resolve, 'image/jpeg', JPEG_QUALITY),
  )
  if (!jpeg) throw new Error('The picture could not be compressed')
  return blobToDataUrl(jpeg)
}
