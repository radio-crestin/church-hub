/**
 * Scrolls a row sideways until an item of it is whole in view, or not at all
 * when it is. Unlike `scrollIntoView`, never the page the row is on: one that
 * comes back scrolled past its tabs stays there.
 */
export function revealInRow(row: HTMLElement, item: HTMLElement): void {
  const box = row.getBoundingClientRect()
  const { left, right } = item.getBoundingClientRect()
  if (left < box.left) row.scrollLeft += left - box.left
  else if (right > box.right)
    row.scrollLeft += Math.min(right - box.right, left - box.left)
}
