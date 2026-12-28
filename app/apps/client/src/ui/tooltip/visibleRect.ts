/**
 * The part of a control that is in sight, in the window's coordinates: a
 * timeline wider than what scrolls it is pointed at where it shows, not at its
 * middle far off the screen. All of it when none is in sight.
 */
export function visibleRect(element: HTMLElement): DOMRect {
  const whole = element.getBoundingClientRect()
  let { left, top, right, bottom } = whole
  for (
    let inner = element, outer = inner.parentElement;
    outer && getComputedStyle(inner).position !== 'fixed';
    inner = outer, outer = inner.parentElement
  ) {
    const { overflowX, overflowY } = getComputedStyle(outer)
    const box = outer.getBoundingClientRect()
    if (overflowX !== 'visible') {
      left = Math.max(left, box.left)
      right = Math.min(right, box.right)
    }
    if (overflowY !== 'visible') {
      top = Math.max(top, box.top)
      bottom = Math.min(bottom, box.bottom)
    }
  }
  return right > left && bottom > top
    ? new DOMRect(left, top, right - left, bottom - top)
    : whole
}
