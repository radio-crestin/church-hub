import { type RefObject, useLayoutEffect, useRef } from 'react'

/**
 * Keeps a scrolled list where it is as the submenu at its end closes: without
 * it the shorter list would scroll up, and every row move. `roomRef`, an empty
 * element at the list's end, keeps as much of the submenu's room as is on
 * screen, and gives it back as the list is scrolled up.
 */
export function useKeepScroll(
  listRef: RefObject<HTMLElement | null>,
  roomRef: RefObject<HTMLElement | null>,
  isSubmenuOpen: boolean,
) {
  const scrolled = useRef(0)

  // Runs before the paint, so the list is never seen to jump.
  useLayoutEffect(() => {
    const list = listRef.current
    const room = roomRef.current
    if (list || !list || !room) return
    const keep = (top: number) => {
      const rowsEnd =
        room.getBoundingClientRect().top -
        list.getBoundingClientRect().top +
        list.scrollTop +
        Number.parseFloat(getComputedStyle(list).paddingBottom)
      const missing = top > 0 ? top + list.clientHeight - rowsEnd : 0
      room.style.height = `${Math.max(0, missing)}px`
    }
    keep(scrolled.current)
    list.scrollTop = scrolled.current
    const onScroll = () => {
      scrolled.current = list.scrollTop
      if (room.offsetHeight > 0) keep(list.scrollTop)
    }
    list.addEventListener('scroll', onScroll, { passive: true })
    return () => list.removeEventListener('scroll', onScroll)
  }, [listRef, roomRef, isSubmenuOpen])
}
