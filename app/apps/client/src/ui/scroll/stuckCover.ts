/**
 * How far down from the scrolling area's top what sticks there reaches once
 * stuck: the page header and a phone's pinned panels (`data-sticky-header`).
 */
export function stuckCover(area: HTMLElement, target: HTMLElement): number {
  let cover = 0
  for (const stuck of area.querySelectorAll<HTMLElement>(
    'header, [data-sticky-header]',
  )) {
    const style = getComputedStyle(stuck)
    if (style.position !== 'sticky' || stuck.contains(target)) continue
    cover = Math.max(
      cover,
      (Number.parseFloat(style.top) || 0) + stuck.offsetHeight,
    )
  }
  return cover
}
