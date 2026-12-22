import { type RefObject, useEffect } from 'react'

/** Room kept under the submenu's last row, as the list's own padding. */
const BELOW_PX = 8

/**
 * Opened at the end of the sidebar, a submenu would unfold below its edge:
 * the list scrolls with it as it grows, only as far as its rows need, and
 * leaves the scroll to the person once it is all out.
 */
export function useScrollToOpenedSubmenu(
  submenuRef: RefObject<HTMLElement | null>,
  open: boolean,
) {
  useEffect(() => {
    const submenu = submenuRef.current
    const list = submenu?.closest('nav')
    const row = submenu?.previousElementSibling
    if (!open || !submenu || !list || !row) return
    const observer = new ResizeObserver(() => {
      const room = list.getBoundingClientRect()
      const hidden =
        submenu.getBoundingClientRect().bottom + BELOW_PX - room.bottom
      const above = row.getBoundingClientRect().top - room.top
      if (hidden > 0) list.scrollTop += Math.min(hidden, Math.max(above, 0))
      const unfolded = submenu.firstElementChild?.scrollHeight ?? 0
      if (submenu.offsetHeight >= unfolded) observer.disconnect()
    })
    observer.observe(submenu)
    return () => observer.disconnect()
  }, [submenuRef, open])
}
