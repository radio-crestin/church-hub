import { getDefaultSidebarItemSettings } from '../constants'
import type { SidebarMenuItem } from '../types'

/**
 * The page with "always open in a new window" turned on or off. On, it is
 * also allowed a window of its own, which that choice depends on.
 */
export function withAlwaysInWindow(
  item: SidebarMenuItem,
  on: boolean,
): SidebarMenuItem {
  const settings =
    item.settings ??
    getDefaultSidebarItemSettings(
      item.type === 'builtin' ? item.builtinId : undefined,
    )
  const nativeWindow = settings.nativeWindow ?? {
    openInNativeWindow: false,
    autoOpenOnStartup: false,
    forceNativeWindow: false,
  }
  return {
    ...item,
    settings: {
      ...settings,
      nativeWindow: {
        ...nativeWindow,
        openInNativeWindow: on || nativeWindow.openInNativeWindow,
        forceNativeWindow: on,
      },
    },
  }
}
