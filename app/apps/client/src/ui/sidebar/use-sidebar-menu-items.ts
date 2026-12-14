import { useMediaQuery } from '~/hooks/useMediaQuery'
import {
  useResolvedSidebarItems,
  useSidebarConfig,
} from '../../features/sidebar-config'
import type { Permission } from '../../features/users/types'
import { usePermissions } from '../../provider/permissions-provider'

/**
 * The pages the sidebar lists, in the operator's order, that this user may
 * open. Settings and kiosk are left out: the sidebar draws them as their own
 * buttons at its foot, and so are the pages a phone's screen is too small
 * for (Mixing) on a phone.
 */
export function useSidebarMenuItems() {
  const { hasPermission } = usePermissions()
  const { config } = useSidebarConfig()
  const resolvedItems = useResolvedSidebarItems(config?.items)
  // The app layout's phone breakpoint (bottom tabs instead of the sidebar).
  const isPhone = !useMediaQuery('(min-width: 768px)')

  return resolvedItems.filter((item) => {
    if (item.id === 'settings' || item.id === 'kiosk') {
      return false
    }
    if (isPhone && item.hiddenOnPhone) {
      return false
    }
    // Custom pages: check dynamic permission
    if (item.isCustom) {
      return hasPermission(item.permission as Permission)
    }
    // Built-in items: check their permission
    return item.permission ? hasPermission(item.permission) : true
  })
}
