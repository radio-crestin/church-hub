import { type MouseEvent, type RefObject, useLayoutEffect, useRef } from 'react'

/** A click this soon after hovering opened the submenu was aimed before it did. */
const AIMED_BEFORE_MS = 500

/**
 * At the end of the sidebar, opening a submenu slides its rows under a
 * pointer that was on the parent. A click aimed at the parent then goes to
 * the parent, and the second click of a double click opens nothing. Returns
 * the submenu's click handler, for the capture phase.
 */
export function useStraySubmenuClick(
  submenuRef: RefObject<HTMLElement | null>,
  openedByHover: boolean,
) {
  const parentWas = useRef<{ box: DOMRect; until: number }>(undefined)
  useLayoutEffect(() => {
    const box = submenuRef.current?.previousElementSibling
    parentWas.current =
      openedByHover && box
        ? {
            box: box.getBoundingClientRect(),
            until: performance.now() + AIMED_BEFORE_MS,
          }
        : undefined
  }, [submenuRef, openedByHover])

  return (event: MouseEvent) => {
    const was = parentWas.current
    const isForParent =
      was !== undefined &&
      performance.now() < was.until &&
      event.clientX >= was.box.left &&
      event.clientX <= was.box.right &&
      event.clientY >= was.box.top &&
      event.clientY <= was.box.bottom
    if (event.detail < 2 && !isForParent) return
    event.preventDefault()
    event.stopPropagation()
    if (event.detail < 2) {
      submenuRef.current?.previousElementSibling?.querySelector('a')?.click()
    }
  }
}
