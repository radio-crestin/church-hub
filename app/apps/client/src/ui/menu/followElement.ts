import type { RefObject } from 'react'

/**
 * Calls `onMove` each time the element is somewhere else, or another size,
 * than a frame ago. No event tells of every move: a pinned stage goes on
 * shrinking after the page's scroll has ended, and its buttons move with it.
 */
export function followElement(
  element: RefObject<Element | null>,
  onMove: () => void,
): () => void {
  let last = element.current?.getBoundingClientRect()
  let frame = requestAnimationFrame(function look() {
    frame = requestAnimationFrame(look)
    const now = element.current?.getBoundingClientRect()
    const hasMoved = (['x', 'y', 'width', 'height'] as const).some(
      (side) => now?.[side] !== last?.[side],
    )
    last = now
    if (hasMoved) onMove()
  })
  return () => cancelAnimationFrame(frame)
}
