import type { ReactNode } from 'react'

import { moveInSubmenu } from './moveInSubmenu'
import type { SidebarSubmenuState } from './use-sidebar-submenu'

interface SidebarSubmenuProps {
  submenu: SidebarSubmenuState
  /** Its name ("Mixing views"). */
  label: string
  /** Its page is the last one, right above it; else it is a group of its own, titled. */
  isUnderItsPage: boolean
  isCollapsed: boolean
  children: ReactNode
}

/**
 * A sidebar page's submenu: rows at the end of the sidebar's list, after every
 * page, so that opening or closing it moves and covers none of them. Its rows
 * never widen the sidebar (`contain`).
 */
export function SidebarSubmenu({
  submenu: { id, open, toggleRef },
  label,
  isUnderItsPage,
  isCollapsed,
  children,
}: SidebarSubmenuProps) {
  return (
    <div
      id={id}
      hidden={!open}
      data-sidebar-submenu
      role="group"
      aria-label={label}
      onKeyDown={(event) =>
        moveInSubmenu(event, () => toggleRef.current?.focus())
      }
      className={`flex shrink-0 flex-col gap-0.5 [contain:inline-size] ${
        isUnderItsPage ? 'mt-0.5' : 'mt-2 border-t border-line pt-2'
      }`}
    >
      {!isUnderItsPage && !isCollapsed && (
        <h2 className="px-3 pt-1 pb-1.5 text-[13px] font-medium text-fg md:px-2.5">
          {label}
        </h2>
      )}
      {children}
    </div>
  )
}
