import { type RefObject, useLayoutEffect } from 'react'

/** The sidebar list's padding at each side (`p-2`). */
const SIDE_PX = 8

/**
 * Keeps the sidebar list's scrollbar inside its right padding. Its room is
 * always taken (`scrollbar-gutter: stable`), so a scrollbar that appears
 * narrows no row; where scrollbars lie over the page it takes none.
 */
export function useScrollbarInPadding(listRef: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return
    const scrollbar = list.offsetWidth - list.clientWidth
    list.style.paddingRight = `${Math.max(0, SIDE_PX - scrollbar)}px`
  }, [listRef])
}
