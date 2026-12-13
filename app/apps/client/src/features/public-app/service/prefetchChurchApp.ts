import { prefetchBrowserServer } from '~/features/browser-server'
import { createLogger } from '~/utils/logger'

const logger = createLogger('public-app')

let started = false

/**
 * Right after a sign-in, while its churches are listed, the app's start
 * that follows gets ready: the browser server's code and what its first
 * start downloads land in the browser's cache. Once per page.
 */
export function prefetchChurchApp(): void {
  if (started) return
  started = true
  prefetchBrowserServer().catch((error) =>
    logger.warn('Could not prefetch the church app', error),
  )
}
