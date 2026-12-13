import {
  openPageInBrowserWindow,
  openPageInNativeWindow,
} from '~/features/sidebar-config/service'
import { openWebPageInNewTab } from '~/features/sidebar-config/utils/webPageUrl'
import { isTauri } from '~/utils/isTauri'
import type { SidebarPageTarget } from './openPageElsewhere'

/**
 * Opens a sidebar page in a window of its own, or brings back the one it
 * already has: an app window on the desktop, a browser window otherwise (a
 * custom page's site in a new tab). False when the browser blocked it.
 */
export async function openPageInWindow(
  page: SidebarPageTarget,
): Promise<boolean> {
  if (isTauri()) {
    await openPageInNativeWindow(
      page.pageId,
      page.label,
      page.to,
      page.iconName,
      page.externalUrl,
      page.customIconUrl,
    )
    return true
  }
  if (page.externalUrl) {
    openWebPageInNewTab(page.externalUrl)
    return true
  }
  return openPageInBrowserWindow(page.pageId, page.to)
}
