import { type ReactNode, useRef } from 'react'

import { moveInSubmenu } from './moveInSubmenu'
import { useRevealSubmenu } from './use-reveal-submenu'
import type { SidebarSubmenuState } from './use-sidebar-submenu'

interface SidebarSubmenuProps {
  submenu: SidebarSubmenuState
  /** Its name ("Mixing views"). */
  label: string
  children: ReactNode
}

/**
 * A sidebar page's submenu: rows right below the page's own, which unfold and
 * push the pages after it down. Its rows never widen the sidebar (`contain`).
 */
export function SidebarSubmenu({
  submenu: { id, open, toggleRef },
  label,
  children,
}: SidebarSubmenuProps) {
  const ref = useRef<HTMLDivElement>(null)
  useRevealSubmenu(ref, open)
  return (
    <div
      ref={ref}
      id={id}
      hidden={!open}
      data-sidebar-submenu
      role="group"
      aria-label={label}
      onKeyDown={(event) =>
        moveInSubmenu(event, () => toggleRef.current?.focus())
      }
      className={`grid shrink-0 [contain:inline-size] transition-[grid-template-rows,display] transition-discrete duration-200 ease-out motion-reduce:transition-none starting:grid-rows-[0fr] ${
        open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
      }`}
    >
      {/* `clip`, not `hidden`: a view reached while it unfolds must not scroll it. */}
      <div className="flex min-h-0 min-w-0 flex-col gap-0.5 overflow-clip">
        {children}
      </div>
    </div>
  )
}
