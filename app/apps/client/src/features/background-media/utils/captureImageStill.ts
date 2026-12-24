import { createLogger } from '~/utils/logger'
import { drawStill } from './drawStill'
import { shrinkImage } from './shrinkImage'

const logger = createLogger('app:background-media')

/**
 * Loads an image once and keeps only a small copy of it (an animated GIF's
 * first frame).
 *
 * Some images can be shown but not fetched: a `blob:` one (the web app's
 * content policy) and one a church's bucket serves without CORS headers.
 * Those are drawn from an image element, which holds the page while it
 * decodes.
 */
export async function captureImageStill(
  src: string,
): Promise<HTMLCanvasElement> {
  if (src.startsWith('blob:')) return captureFromElement(src)
  let bitmap: ImageBitmap
  try {
    bitmap = await shrinkImage(src)
  } catch (error) {
    logger.debug(`${src} can't be fetched, trying it as an image`, error)
    return captureFromElement(src)
  }
  const still = drawStill(bitmap, bitmap.width, bitmap.height)
  bitmap.close()
  return still
}

async function captureFromElement(src: string): Promise<HTMLCanvasElement> {
  const image = new Image()
  image.decoding = 'async'
  image.src = src
  try {
    await image.decode()
    return drawStill(image, image.naturalWidth, image.naturalHeight)
  } finally {
    image.removeAttribute('src')
  }
}
