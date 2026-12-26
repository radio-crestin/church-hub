import { createLogger } from '~/utils/logger'
import { shrinkImage } from './shrinkImage'

const logger = createLogger('app:background-media')

/**
 * The URL of a small copy of an image. One that can be shown but not fetched
 * (a bucket that serves it without CORS headers) is shown as it is.
 */
export async function captureImageStill(src: string): Promise<string> {
  try {
    return URL.createObjectURL(await shrinkImage(src))
  } catch (error) {
    logger.debug(`${src} can't be shrunk, showing it as it is`, error)
    return src
  }
}
