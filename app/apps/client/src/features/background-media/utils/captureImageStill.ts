import { createLogger } from '~/utils/logger'
import { shrinkImage } from './shrinkImage'

const logger = createLogger('app:background-media')

/**
 * The URL of a small copy of an image. Some images can be shown but not
 * fetched: a `blob:` one (the web app's content policy) and one a church's
 * bucket serves without CORS headers. Those are shown as they are.
 */
export async function captureImageStill(src: string): Promise<string> {
  if (src.startsWith('blob:')) return src
  try {
    return URL.createObjectURL(await shrinkImage(src))
  } catch (error) {
    logger.debug(`${src} can't be shrunk, showing it as it is`, error)
    return src
  }
}
