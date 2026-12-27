import { type RefObject, useLayoutEffect, useRef } from 'react'

/**
 * Scrolls the sidebar's list along as the user opens a submenu that reaches
 * below what shows: as far as the row after it, so the user sees where that
 * went, but never past its page's own row.
 * A submenu already open when the page loads scrolls nothing.
 */
export function useRevealSubmenu(
  submenuRef: RefObject<HTMLElement | null>,
  open: boolean,
) {
  const wasOpen = useRef(open)

  useLayoutEffect(() => {
    const opened = open && !wasOpen.current
    wasOpen.current = open
    const submenu = submenuRef.current
    const pageRow = submenu?.previousElementSibling
    const list = submenu?.closest('[data-testid="sidebar-pages"]')
    if (!opened || !submenu || !pageRow || !list) return
    const last = submenu.nextElementSibling ?? submenu
    const reveal = () => {
      const { top, bottom } = list.getBoundingClientRect()
      const below = last.getBoundingClientRect().bottom - bottom
      const above = pageRow.getBoundingClientRect().top - top
      const by = Math.min(Math.ceil(below), Math.floor(above))
      if (by > 0) list.scrollTop += by
    }
    reveal()
    // While it unfolds, with every step of its height.
    const unfolding = new ResizeObserver(reveal)
    unfolding.observe(submenu)
    const stop = () => unfolding.disconnect()
    Promise.allSettled(submenu.getAnimations().map((a) => a.finished)).then(
      () => {
        if (submenu.isConnected && !submenu.hidden) reveal()
        stop()
      },
    )
    return stop
  }, [submenuRef, open])
}
