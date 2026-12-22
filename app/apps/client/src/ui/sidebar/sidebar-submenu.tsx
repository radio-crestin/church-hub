import { type ReactNode, useRef } from 'react'

import { moveInSubmenu } from './moveInSubmenu'
import { useScrollToOpenedSubmenu } from './use-scroll-to-opened-submenu'

interface SidebarSubmenuProps {
  id: string
  open: boolean
  /** Its name for assistive technology ("Mixing views"). */
  label: string
  /** Where the left arrow goes back to: the toggle that opened it. */
  onBack: () => void
  children: ReactNode
}

/**
 * A sidebar row's submenu, under it. It opens and closes on its height with
 * a light fade, 180 ms ease-out, and not at all with reduced motion; closed,
 * its rows are hidden (once it has folded) and out of the tab order. Opened,
 * they are visible at once, so they can take the focus.
 */
export function SidebarSubmenu({
  id,
  open,
  label,
  onBack,
  children,
}: SidebarSubmenuProps) {
  const ref = useRef<HTMLDivElement>(null)
  useScrollToOpenedSubmenu(ref, open)
  return (
    <div
      ref={ref}
      id={id}
      data-open={open}
      inert={!open}
      className="invisible grid grid-rows-[0fr] opacity-0 transition-[grid-template-rows,opacity,visibility] duration-180 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none motion-safe:data-[open=true]:transition-[grid-template-rows,opacity] data-[open=true]:visible data-[open=true]:grid-rows-[1fr] data-[open=true]:opacity-100"
    >
      <div
        role="group"
        aria-label={label}
        onKeyDown={(event) => moveInSubmenu(event, onBack)}
        className="flex min-h-0 flex-col gap-0.5 overflow-hidden"
      >
        {children}
      </div>
    </div>
  )
}
