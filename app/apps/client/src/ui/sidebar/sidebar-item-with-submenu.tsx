import { useIsPhone } from '~/hooks/useIsPhone'
import { SidebarFlyoutRow } from './sidebar-flyout-row'
import { SidebarInlineSubmenuRow } from './sidebar-inline-submenu-row'
import type { SidebarItemWithSubmenuProps } from './sidebar-submenu-types'

/**
 * A sidebar page with a submenu: under its row (the phone's menu shows the
 * same), or, while the sidebar is collapsed to icons, only beside it.
 */
export function SidebarItemWithSubmenu(props: SidebarItemWithSubmenuProps) {
  const isPhone = useIsPhone()
  return props.isCollapsed && !isPhone ? (
    <SidebarFlyoutRow {...props} />
  ) : (
    <SidebarInlineSubmenuRow {...props} />
  )
}
