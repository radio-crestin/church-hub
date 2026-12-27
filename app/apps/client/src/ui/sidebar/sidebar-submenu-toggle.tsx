import { ChevronDown } from 'lucide-react'
import type { KeyboardEvent } from 'react'

import { submenuRows } from './moveInSubmenu'
import type { SidebarSubmenuState } from './use-sidebar-submenu'

interface SidebarSubmenuToggleProps {
  submenu: SidebarSubmenuState
  /** The submenu's name ("Mixing views"); open or closed is said by aria-expanded. */
  label: string
}

/**
 * The arrow at the right of a sidebar row (narrow beside the icon of a
 * collapsed sidebar), the one thing that opens its submenu: a click, a tap or
 * Enter toggles it; the right arrow opens it, then goes into it; the left
 * arrow closes it.
 */
export function SidebarSubmenuToggle({
  submenu: { id, open, setOpen, toggleRef },
  label,
}: SidebarSubmenuToggleProps) {
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const firstRow = () => submenuRows(document.getElementById(id))[0]
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      if (open) firstRow()?.focus()
      else setOpen(true)
    } else if (event.key === 'ArrowLeft' && open) {
      event.preventDefault()
      setOpen(false)
    } else if (event.key === 'ArrowDown' && open) {
      event.preventDefault()
      firstRow()?.focus()
    }
  }
  return (
    <button
      ref={toggleRef}
      type="button"
      aria-expanded={open}
      aria-controls={id}
      aria-label={label}
      data-testid="sidebar-submenu-toggle"
      onClick={() => setOpen(!open)}
      onKeyDown={onKeyDown}
      className="absolute top-1/2 right-0 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-fg-hint transition-colors duration-150 hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus md:right-1 md:h-7 md:w-7 md:in-data-[collapsed=true]:right-0 md:in-data-[collapsed=true]:h-9 md:in-data-[collapsed=true]:w-6 md:in-data-[collapsed=true]:hover:bg-transparent"
    >
      <ChevronDown
        aria-hidden="true"
        size={16}
        strokeWidth={1.5}
        className={`transition-transform duration-200 ease-out motion-reduce:transition-none ${open ? '' : '-rotate-90'}`}
      />
    </button>
  )
}
