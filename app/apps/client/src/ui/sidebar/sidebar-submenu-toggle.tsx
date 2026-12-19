import { ChevronDown } from 'lucide-react'
import type { KeyboardEvent, Ref } from 'react'

import { submenuRows } from './moveInSubmenu'

interface SidebarSubmenuToggleProps {
  open: boolean
  /** The submenu's id. */
  controls: string
  /** The submenu's name ("Mixing views"); open or closed is said by aria-expanded. */
  label: string
  onOpenChange: (open: boolean) => void
  ref?: Ref<HTMLButtonElement>
}

/**
 * The chevron at the right of a sidebar row that opens its submenu (it turns
 * at once: only the submenu moves): a click, Enter or Space toggles it; the right arrow opens it, then goes into it;
 * the left arrow closes it.
 */
export function SidebarSubmenuToggle({
  open,
  controls,
  label,
  onOpenChange,
  ref,
}: SidebarSubmenuToggleProps) {
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const firstRow = () => submenuRows(document.getElementById(controls))[0]
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      if (open) firstRow()?.focus()
      else onOpenChange(true)
    } else if (event.key === 'ArrowLeft' && open) {
      event.preventDefault()
      onOpenChange(false)
    } else if (event.key === 'ArrowDown' && open) {
      event.preventDefault()
      firstRow()?.focus()
    }
  }
  return (
    <button
      ref={ref}
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      aria-label={label}
      onClick={() => onOpenChange(!open)}
      onKeyDown={onKeyDown}
      className="absolute top-1/2 right-0 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-fg-hint transition-colors duration-150 hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus md:right-1 md:h-7 md:w-7"
    >
      <ChevronDown
        aria-hidden="true"
        size={16}
        strokeWidth={1.5}
        className={open ? '' : '-rotate-90'}
      />
    </button>
  )
}
