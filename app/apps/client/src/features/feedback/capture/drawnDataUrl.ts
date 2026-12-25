import { blobToDataUrl } from './blobToDataUrl'

interface Drawable {
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement
  width: number
  height: number
}

/**
 * What an image, a video or a canvas shows now, as a data URL no larger
 * than `box` (CSS pixels) needs at `scale`: a 4K background behind a small
 * preview costs only the preview. Null when it shows nothing, or when it
 * comes from a site that doesn't let its pictures be read.
 */
export async function drawnDataUrl(
  { source, width, height }: Drawable,
  box: { width: number; height: number },
  scale: number,
): Promise<string | null> {
  if (!width || !height || !box.width || !box.height) return null
  const ratio = Math.min(
    1,
    Math.max(box.width / width, box.height / height) * scale,
  )
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * ratio))
  canvas.height = Math.max(1, Math.round(height * ratio))
  canvas.getContext('2d')?.drawImage(source, 0, 0, canvas.width, canvas.height)
  try {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', 0.9),
    )
    return blob && (await blobToDataUrl(blob))
  } catch (error) {
    if (error instanceof DOMException && error.name === 'SecurityError') {
      return null
    }
    throw error
  }
}
