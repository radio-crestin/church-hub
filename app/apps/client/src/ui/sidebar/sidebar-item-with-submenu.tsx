import type { ComponentProps } from 'react'

import { SidebarItem } from './sidebar-item'
import { SidebarSubmenuToggle } from './sidebar-submenu-toggle'
import type { SidebarSubmenuState } from './use-sidebar-submenu'

export interface SidebarItemWithSubmenuProps
  extends ComponentProps<typeof SidebarItem> {
  submenu: SidebarSubmenuState
  /** The submenu's name, for its arrow ("Mixing views"). */
  submenuLabel: string
  /** One of the submenu's rows is the current place. */
  hasCurrentRow: boolean
}

/**
 * A sidebar page with a submenu (`SidebarSubmenu`, at the end of the list).
 * The row goes to the page; only the arrow on it opens and closes the submenu.
 * While a row in there is current, the page isn't marked selected too.
 */
export function SidebarItemWithSubmenu({
  submenu,
  submenuLabel,
  hasCurrentRow,
  ...item
}: SidebarItemWithSubmenuProps) {
  const showsCurrent = submenu.open && hasCurrentRow
  return (
    <div className="relative" onMouseEnter={() => submenu.setOpen(true)}>
      <SidebarItem
        {...item}
        isActive={item.isActive && !showsCurrent}
        isParentOfCurrent={item.isActive && showsCurrent}
        hasTrailingAction
      />
      <SidebarSubmenuToggle submenu={submenu} label={submenuLabel} />
    </div>
  )
}
