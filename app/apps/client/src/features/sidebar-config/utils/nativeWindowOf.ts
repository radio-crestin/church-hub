import type { NativeWindowSettings, SidebarConfiguration } from '../types'

const ALWAYS_IN_WINDOW: NativeWindowSettings = {
  openInNativeWindow: true,
  autoOpenOnStartup: false,
  forceNativeWindow: true,
}

/** How a row of the sidebar opens in a window of its own: its item's settings, or, for a row with no item (Settings, one of Mixer's tabs), whether it always does. */
export function nativeWindowOf(
  config: SidebarConfiguration | undefined,
  pageId: string,
): NativeWindowSettings | undefined {
  const item = config?.items.find(({ id }) => id === pageId)
  if (item) return item.settings?.nativeWindow
  return config?.alwaysInWindow?.includes(pageId) ? ALWAYS_IN_WINDOW : undefined
}
