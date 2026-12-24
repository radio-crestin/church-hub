import { type RefObject, useId, useRef, useState } from 'react'

/** What a sidebar row and its submenu, further down the list, share. */
export interface SidebarSubmenuState {
  /** The submenu's id. */
  id: string
  open: boolean
  setOpen: (open: boolean) => void
  /** The arrow on the row, which opens it. */
  toggleRef: RefObject<HTMLButtonElement | null>
}

/**
 * A sidebar page's submenu: closed until the user opens it, then as they left
 * it, on every page and after a restart, on this device (like the collapsed
 * sidebar).
 */
export function useSidebarSubmenu(pageId: string): SidebarSubmenuState {
  const key = `sidebar-submenu-${pageId}`
  const [open, setOpen] = useState(() => localStorage.getItem(key) === 'open')
  return {
    id: useId(),
    open,
    setOpen: (next) => {
      localStorage.setItem(key, next ? 'open' : 'closed')
      setOpen(next)
    },
    toggleRef: useRef<HTMLButtonElement>(null),
  }
}
