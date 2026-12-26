import { isMobile, isTauri } from '~/config'

/**
 * Whether the app can lay a webview over its window, or open a page in a
 * window of its own: the desktop app only. A browser has neither, and the
 * phone app refuses both (app/tauri/capabilities/mobile.json).
 */
export function hasPageWebviews(): boolean {
  return isTauri() && !isMobile()
}
