import { isTouchScreen } from '~/utils/isTouchScreen'

/** Room left between the field and what sticks above it. */
const GAP_PX = 8

/**
 * How far down from the scrolling area's top what sticks there reaches once
 * stuck: the page header and a phone's pinned panels (`data-sticky-header`).
 */
function stuckCover(area: HTMLElement, field: HTMLElement): number {
  let cover = 0
  for (const stuck of area.querySelectorAll<HTMLElement>(
    'header, [data-sticky-header]',
  )) {
    const style = getComputedStyle(stuck)
    if (style.position !== 'sticky' || stuck.contains(field)) continue
    cover = Math.max(
      cover,
      (Number.parseFloat(style.top) || 0) + stuck.offsetHeight,
    )
  }
  return cover
}

/** How far the area must scroll to show the field as `toTop` asks. */
function scrollNeeded(area: HTMLElement, field: HTMLElement, toTop: boolean) {
  const areaRect = area.getBoundingClientRect()
  const fieldRect = field.getBoundingClientRect()
  const belowCover =
    fieldRect.top - (areaRect.top + stuckCover(area, field) + GAP_PX)
  if (toTop || belowCover < 0) return belowCover
  return Math.max(0, fieldRect.bottom + GAP_PX - areaRect.bottom)
}

/**
 * Shows a focused search field in the page's scrolling area
 * (`data-page-scroll`), never under its stuck header. On a touch screen it
 * goes to the top, just under that header: the on-screen keyboard takes the
 * bottom, and the results need the room between. With a mouse and keyboard
 * it is only brought wholly into view. Measured again on the next frames,
 * as a phone's pinned panels shrink once the page scrolls under them.
 */
export function revealSearchField(field: HTMLElement) {
  const area = field.closest<HTMLElement>('[data-page-scroll]')
  if (!area) return
  const toTop = isTouchScreen()
  const reveal = (framesLeft: number) => {
    area.scrollTop += scrollNeeded(area, field, toTop)
    if (framesLeft > 0) requestAnimationFrame(() => reveal(framesLeft - 1))
  }
  reveal(2)
}
