import { appPath } from '~/utils/appBasepath'
import { createLogger } from '~/utils/logger'
import { standaloneRoute } from '../utils/standaloneRoute'

const logger = createLogger('app:pageWindow')

/** The size a page's browser window opens at. */
const WINDOW_FEATURES = 'popup,width=1200,height=800'

/** The browser windows this tab opened, one per page. */
const openWindows = new Map<string, Window>()

/**
 * Opens a page on its own in a browser window, or brings back the one this
 * tab already opened for it. False when the browser blocked the window.
 */
export function openPageInBrowserWindow(
  pageId: string,
  route: string,
): boolean {
  const open = openWindows.get(pageId)
  if (open && !open.closed) {
    logger.debug(`Window for ${pageId} is open, focusing it`)
    open.focus()
    return true
  }
  const url = `${window.location.origin}${appPath(standaloneRoute(route))}`
  const opened = window.open(url, `church-hub-page-${pageId}`, WINDOW_FEATURES)
  if (!opened) {
    logger.warn(`The browser blocked the window for ${pageId}`)
    return false
  }
  openWindows.set(pageId, opened)
  return true
}
