import {
  openInBrowserTab,
  openPageInNativeWindow,
} from '~/features/sidebar-config/service'
import type { NativeWindowSettings } from '~/features/sidebar-config/types'
import { openWebPageInNewTab } from '~/features/sidebar-config/utils/webPageUrl'
import { isTauri } from '~/utils/isTauri'
import { createLogger } from '~/utils/logger'

const logger = createLogger('app:sidebar')

export interface SidebarPageTarget {
  pageId: string
  label: string
  to: string
  nativeWindowSettings?: NativeWindowSettings
  /** Icon name for custom pages (used for window icon) */
  iconName?: string
  /** External URL for custom pages (loaded directly in native window) */
  externalUrl?: string
  /** Custom icon URL (base64 data URL) for favicon */
  customIconUrl?: string
}

/** Whether a page opens in its own app window rather than a browser tab. */
export function opensInNativeWindow(page: SidebarPageTarget): boolean {
  return isTauri() && !!page.nativeWindowSettings?.openInNativeWindow
}

/**
 * Opens a sidebar page beside the current one: in its own app window when the
 * page allows it, otherwise in a new browser tab. What a middle-click does.
 */
export function openPageElsewhere(page: SidebarPageTarget): void {
  if (opensInNativeWindow(page)) {
    logger.debug(`Opening ${page.pageId} in native window`)
    void openPageInNativeWindow(
      page.pageId,
      page.label,
      page.to,
      page.iconName,
      page.externalUrl,
      page.customIconUrl,
    )
    return
  }
  logger.debug(`Opening ${page.pageId} in browser tab`)
  if (page.externalUrl) openWebPageInNewTab(page.externalUrl)
  else openInBrowserTab(page.to)
}
