import { getServerPort } from '~/config'
import { appPath } from '~/utils/appBasepath'
import { isTauri } from '~/utils/isTauri'
import { createLogger } from '~/utils/logger'
import { pageWindowBounds } from './pageWindowBounds'
import {
  generateWindowIcon,
  generateWindowIconFromImage,
} from '../utils/generateWindowIcon'
import { isWebPageUrl, openWebPageInNewTab } from '../utils/webPageUrl'
import { toLogicalBounds, type WindowBounds } from '../utils/windowBounds'

const logger = createLogger('app:pageWindow')

/**
 * Where each page window was last left, in logical pixels: the unit window
 * creation takes. (The older `sidebar-page-window-positions` held physical
 * pixels, which reopened windows at twice their size on HiDPI screens.)
 */
const WINDOW_BOUNDS_KEY = 'sidebar-page-window-bounds'

/** The size a page window opens at when the shell names no monitor. */
const FALLBACK_SIZE = { width: 1200, height: 800 }

interface PageWindowState extends WindowBounds {
  maximized: boolean
}

type PageWindowStates = Record<string, PageWindowState>

/**
 * Gets the frontend base URL for page windows
 */
function getFrontendUrl(): string {
  if (isTauri()) {
    return `http://127.0.0.1:${getServerPort()}`
  }
  return window.location.origin + appPath('')
}

/**
 * Saves window state to localStorage
 */
function savePageWindowState(pageId: string, state: PageWindowState): void {
  try {
    const states = getStoredStates()
    states[pageId] = state
    localStorage.setItem(WINDOW_BOUNDS_KEY, JSON.stringify(states))
  } catch (error) {
    logger.error('Failed to save window state:', error)
  }
}

/**
 * Gets stored window states
 */
function getStoredStates(): PageWindowStates {
  try {
    const stored = localStorage.getItem(WINDOW_BOUNDS_KEY)
    return stored ? JSON.parse(stored) : {}
  } catch {
    return {}
  }
}

/**
 * Gets stored state for a specific page
 */
function getPageWindowState(pageId: string): PageWindowState | null {
  const states = getStoredStates()
  return states[pageId] || null
}

/**
 * Opens a sidebar page in a new browser tab
 */
export function openInBrowserTab(route: string): void {
  const url = `${getFrontendUrl()}${route}`
  window.open(url, '_blank')
}

/**
 * Opens a sidebar page in a native Tauri window
 * For custom pages with external URLs, loads the URL directly with proper user agent
 * For built-in pages, loads the app route
 *
 * @param pageId - Unique identifier for the page
 * @param pageLabel - Display title for the window
 * @param pageRoute - App route (e.g., /bible, /custom-page/123)
 * @param iconName - Optional Lucide icon name for window icon
 * @param externalUrl - Optional external URL for custom pages (e.g., https://web.whatsapp.com)
 * @param customIconUrl - Optional custom icon URL (base64 data URL) for favicon
 */
export async function openPageInNativeWindow(
  pageId: string,
  pageLabel: string,
  pageRoute: string,
  iconName?: string,
  externalUrl?: string,
  customIconUrl?: string,
): Promise<void> {
  logger.debug(`Opening page ${pageId} (${pageLabel}) at ${pageRoute}`, {
    externalUrl,
    customIconUrl: customIconUrl ? 'present' : 'none',
  })
  if (externalUrl && !isWebPageUrl(externalUrl)) {
    logger.warn(`Page ${pageId} has no web address; it isn't opened`)
    return
  }

  if (!isTauri()) {
    logger.debug('Not in Tauri, opening in browser tab')
    // For external URLs in browser, open them directly
    if (externalUrl) {
      openWebPageInNewTab(externalUrl)
    } else {
      openInBrowserTab(pageRoute)
    }
    return
  }

  try {
    const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow')
    const { invoke } = await import('@tauri-apps/api/core')

    const windowLabel = `page-${pageId}`
    // For custom pages with external URLs, load the external URL directly
    // For app routes, add standalone=true to hide the sidebar
    const url = externalUrl
      ? externalUrl
      : `${getFrontendUrl()}${pageRoute}${pageRoute.includes('?') ? '&' : '?'}standalone=true`

    const storedState = getPageWindowState(pageId)
    const bounds = await pageWindowBounds(storedState)
    const size = bounds ?? FALLBACK_SIZE

    // For external URLs, use our Rust command which sets up on_navigation
    // and on_new_window handlers to open external links in the system browser
    if (externalUrl) {
      logger.debug(
        'Creating native window via Rust command with external link handlers',
      )
      await invoke('create_native_page_window', {
        label: windowLabel,
        url,
        title: pageLabel,
        width: size.width,
        height: size.height,
        x: bounds?.x ?? null,
        y: bounds?.y ?? null,
        center: !bounds,
      })
    } else {
      // Check if window already exists
      const existingWindow = await WebviewWindow.getByLabel(windowLabel)
      if (existingWindow) {
        logger.debug('Window exists, focusing and bringing to front')
        const isMinimized = await existingWindow.isMinimized()
        if (isMinimized) {
          await existingWindow.unminimize()
        }
        await existingWindow.setFocus()
        return
      }

      // For app routes, use the JS API (no external link handling needed)
      const windowOptions: Record<string, unknown> = {
        url,
        title: pageLabel,
        width: size.width,
        height: size.height,
        x: bounds?.x,
        y: bounds?.y,
        center: !bounds,
        resizable: true,
        maximizable: true,
        minimizable: true,
        decorations: true,
        skipTaskbar: false,
        focus: true,
      }

      logger.debug('Creating window with options:', windowOptions)
      const webview = new WebviewWindow(windowLabel, windowOptions)

      webview.once('tauri://error', (e) => {
        logger.error('tauri://error event:', e)
      })
    }

    // Wait for window to be ready, then set icon and tracking
    await new Promise((resolve) => setTimeout(resolve, 300))

    const win = await WebviewWindow.getByLabel(windowLabel)
    if (!win) {
      logger.error('Could not get window by label after creation')
      return
    }

    // Restore maximized state if it was saved
    if (storedState?.maximized) {
      logger.debug('Restoring maximized state')
      await win.maximize()
    }

    // Set custom icon
    if (customIconUrl) {
      try {
        const iconData = await generateWindowIconFromImage(customIconUrl)
        if (iconData) {
          await win.setIcon(iconData)
          logger.debug('Custom favicon icon set')
        }
      } catch (iconError) {
        logger.warn('Failed to set custom favicon icon:', iconError)
      }
    } else if (iconName) {
      try {
        const iconData = await generateWindowIcon(iconName)
        if (iconData) {
          await win.setIcon(iconData)
          logger.debug('Custom icon set')
        }
      } catch (iconError) {
        logger.warn('Failed to set custom icon:', iconError)
      }
    }

    // Remember where the operator leaves the window. A maximized window
    // keeps the bounds it had before, so it un-maximizes back to them, and a
    // minimized one is skipped (Windows parks it at -32000,-32000).
    let lastBounds: WindowBounds | null = bounds
    const trackState = async () => {
      try {
        const w = await WebviewWindow.getByLabel(windowLabel)
        if (!w || (await w.isMinimized())) return
        const maximized = await w.isMaximized()
        if (!maximized) {
          lastBounds = toLogicalBounds(
            await w.outerPosition(),
            await w.innerSize(),
            await w.scaleFactor(),
          )
        }
        if (lastBounds)
          savePageWindowState(pageId, { ...lastBounds, maximized })
      } catch {
        // Window might be closed
      }
    }

    win.listen('tauri://move', trackState)
    win.listen('tauri://resize', trackState)
  } catch (error) {
    logger.error('Error opening native window:', error)
    openInBrowserTab(pageRoute)
  }
}

/**
 * Closes a native page window
 */
export async function closePageWindow(pageId: string): Promise<void> {
  logger.debug(`Closing page ${pageId}`)
  if (!isTauri()) return

  try {
    const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow')
    const windowLabel = `page-${pageId}`
    const win = await WebviewWindow.getByLabel(windowLabel)
    if (win) {
      await win.close()
      logger.debug('Window closed successfully')
    }
  } catch (error) {
    logger.error('Failed to close page window:', error)
  }
}

/**
 * Checks if a page window is currently open
 */
export async function isPageWindowOpen(pageId: string): Promise<boolean> {
  if (!isTauri()) return false

  try {
    const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow')
    const windowLabel = `page-${pageId}`
    const win = await WebviewWindow.getByLabel(windowLabel)
    return win !== null
  } catch {
    return false
  }
}

/**
 * Focuses an existing page window, unminimizing if necessary
 */
export async function focusPageWindow(pageId: string): Promise<boolean> {
  if (!isTauri()) return false

  try {
    const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow')
    const windowLabel = `page-${pageId}`
    const win = await WebviewWindow.getByLabel(windowLabel)
    if (win) {
      // Unminimize if minimized
      const isMinimized = await win.isMinimized()
      if (isMinimized) {
        await win.unminimize()
      }
      // Bring to front and focus
      await win.setFocus()
      return true
    }
    return false
  } catch {
    return false
  }
}
