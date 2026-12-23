import type { ComponentProps, ReactNode } from 'react'

import type { SidebarItem } from './sidebar-item'

export interface SidebarItemWithSubmenuProps
  extends ComponentProps<typeof SidebarItem> {
  /** The submenu's name, for its toggle and list ("Mixing views"). */
  submenuLabel: string
  /** One of its rows is the current place. */
  hasCurrentRow: boolean
  /** Its rows (links marked `data-submenu-row`); `onNavigate` is called when one is followed. */
  renderRows: (onNavigate: () => void) => ReactNode
  /** A row was followed: the phone's drawer closes. */
  onNavigate: () => void
  /** The collapsed sidebar must widen to show the submenu, or may narrow again. */
  onPeekChange: (peeking: boolean) => void
}
