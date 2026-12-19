import { useIsPhone } from '~/hooks/useIsPhone'
import { usePermissions } from '~/provider/permissions-provider'
import { SidebarFlyoutRow } from './sidebar-flyout-row'
import { SidebarInlineSubmenuRow } from './sidebar-inline-submenu-row'
import type { SidebarItemWithSubmenuProps } from './sidebar-submenu-types'

/**
 * A sidebar page with a submenu: under its row (the phone's menu shows the
 * same), or, while the sidebar is collapsed to icons, as a flyout beside it.
 */
export function SidebarItemWithSubmenu(props: SidebarItemWithSubmenuProps) {
  const isPhone = useIsPhone()
  const { userId } = usePermissions()
  if (props.isCollapsed && !isPhone) return <SidebarFlyoutRow {...props} />
  const storageKey = `sidebar-submenu-open:${props.pageId}:${userId ?? 'guest'}`
  return (
    <SidebarInlineSubmenuRow
      key={storageKey}
      storageKey={storageKey}
      {...props}
    />
  )
}
