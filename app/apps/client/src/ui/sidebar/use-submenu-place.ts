import { type RefObject, useLayoutEffect, useState } from 'react'

/** Room kept between the submenu and the sidebar's edge or its next row. */
const GAP_PX = 8

export interface SubmenuPlace {
  /** The free space under the row holds all of it: open there, it covers nothing. */
  fits: boolean
  /** From the sidebar's top, under the row. */
  top?: number
  /** From the sidebar's bottom, above the row. */
  bottom?: number
  maxHeight?: number
}

/** Its row is out of sight. */
const HIDDEN: SubmenuPlace = { fits: false, top: 0 }

/**
 * Where a sidebar row's submenu is drawn over the sidebar, so that opening it
 * moves nothing: under the row, or above it when only there it shows whole;
 * where neither side is tall enough, on the taller one, scrolling inside.
 * Measured again whenever the list scrolls, resizes or gets other rows.
 */
export function useSubmenuPlace(
  /** Around the row (its first element) and the submenu. */
  areaRef: RefObject<HTMLElement | null>,
  submenuRef: RefObject<HTMLElement | null>,
): SubmenuPlace {
  const [place, setPlace] = useState(HIDDEN)

  useLayoutEffect(() => {
    const area = areaRef.current
    const submenu = submenuRef.current
    const list = area?.closest('nav')
    if (!area || !submenu || !list) return
    const update = () => {
      const next = placeOf(area, submenu, list)
      setPlace((was) =>
        was.fits === next.fits &&
        was.top === next.top &&
        was.bottom === next.bottom &&
        was.maxHeight === next.maxHeight
          ? was
          : next,
      )
    }
    update()
    const resized = new ResizeObserver(update)
    resized.observe(list)
    // Its rows: the submenu's own height may be limited.
    if (submenu.firstElementChild) resized.observe(submenu.firstElementChild)
    const changed = new MutationObserver(update)
    changed.observe(list, { childList: true, subtree: true })
    list.addEventListener('scroll', update, { passive: true })
    return () => {
      resized.disconnect()
      changed.disconnect()
      list.removeEventListener('scroll', update)
    }
  }, [areaRef, submenuRef])

  return place
}

function placeOf(
  area: HTMLElement,
  submenu: HTMLElement,
  list: HTMLElement,
): SubmenuPlace {
  const sidebar = submenu.offsetParent
  const row = area.firstElementChild?.getBoundingClientRect()
  if (!sidebar || !row) return HIDDEN
  const sidebarBox = sidebar.getBoundingClientRect()
  const listBox = list.getBoundingClientRect()
  // The part of the row in sight.
  const rowTop = Math.max(row.top, listBox.top)
  const rowBottom = Math.min(row.bottom, listBox.bottom)
  if (rowBottom <= rowTop) return HIDDEN

  const height =
    submenu.scrollHeight + submenu.offsetHeight - submenu.clientHeight
  const free = nextRowTop(area, list, row.bottom) - rowBottom
  const under = sidebarBox.bottom - rowBottom - GAP_PX
  const above = rowTop - sidebarBox.top - GAP_PX
  const isUnder = height <= under || under >= above
  return {
    fits: height + GAP_PX <= free,
    maxHeight: isUnder ? under : above,
    ...(isUnder
      ? { top: rowBottom - sidebarBox.top }
      : { bottom: sidebarBox.bottom - rowTop }),
  }
}

/** Where what comes after the row starts: another row or group, or the list's end. */
function nextRowTop(area: HTMLElement, list: HTMLElement, rowBottom: number) {
  return [...list.querySelectorAll('section > *, :scope > *')]
    .filter((other) => !other.contains(area))
    .map((other) => other.getBoundingClientRect())
    .filter((box) => box.height > 0 && box.top >= rowBottom)
    .reduce(
      (top, box) => Math.min(top, box.top),
      list.getBoundingClientRect().bottom,
    )
}
