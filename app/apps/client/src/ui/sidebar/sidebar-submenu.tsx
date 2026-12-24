import type { ReactNode, RefObject } from 'react'

import { moveInSubmenu } from './moveInSubmenu'
import type { SubmenuPlace } from './use-submenu-place'

interface SidebarSubmenuProps {
  ref: RefObject<HTMLDivElement | null>
  id: string
  open: boolean
  /** Where it is drawn. */
  place: SubmenuPlace
  /** Its name for assistive technology ("Mixing views"). */
  label: string
  /** Where the left arrow goes back to: the toggle that opened it. */
  onBack: () => void
  children: ReactNode
}

/**
 * A sidebar row's submenu, drawn over the sidebar next to its row, so nothing
 * moves as it opens or closes: plain where it has free space, a bordered card
 * where it lies over other rows; beside a sidebar collapsed to icons it
 * reaches over the page. It opens with a light fade, and not at all with
 * reduced motion; closed, its rows are hidden and out of the tab order.
 */
export function SidebarSubmenu({
  ref,
  id,
  open,
  place: { fits, ...style },
  label,
  onBack,
  children,
}: SidebarSubmenuProps) {
  return (
    <div
      ref={ref}
      id={id}
      data-sidebar-submenu
      data-open={open}
      data-covers={!fits}
      inert={!open}
      style={style}
      className="invisible absolute inset-x-1 z-20 overflow-y-auto overscroll-contain rounded-[10px] border border-transparent p-[3px] opacity-0 scrollbar-thin data-[covers=true]:border-line data-[covers=true]:bg-panel data-[covers=true]:shadow-popover data-[open=true]:visible data-[open=true]:opacity-100 motion-safe:data-[open=true]:transition-opacity motion-safe:data-[open=true]:duration-120 md:in-data-[collapsed=true]:right-auto md:in-data-[collapsed=true]:w-56 md:in-data-[collapsed=true]:border-line md:in-data-[collapsed=true]:bg-panel md:in-data-[collapsed=true]:shadow-popover"
    >
      <div
        role="group"
        aria-label={label}
        onKeyDown={(event) => moveInSubmenu(event, onBack)}
        className="flex flex-col gap-0.5"
      >
        {children}
      </div>
    </div>
  )
}
