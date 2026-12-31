import { type RefObject, useEffect, useState } from 'react'

import { boxOfPicture } from '../utils/boxOfPicture'

export type PictureBox = ReturnType<typeof boxOfPicture>

/** Where the page's picture lies in `viewRef`, as either changes its size. */
export function usePictureBox(
  viewRef: RefObject<HTMLElement | null>,
): PictureBox | null {
  const [box, setBox] = useState<PictureBox | null>(null)
  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    const measure = () => {
      const now = boxOfPicture(view)
      setBox((before) =>
        before &&
        before.left === now.left &&
        before.top === now.top &&
        before.width === now.width &&
        before.height === now.height
          ? before
          : now,
      )
    }
    measure()
    const resized = new ResizeObserver(measure)
    resized.observe(view)
    // The canvas takes the size of the first frame drawn on it.
    const drawn = new MutationObserver(measure)
    drawn.observe(view, {
      subtree: true,
      childList: true,
      attributeFilter: ['width', 'height'],
    })
    view.addEventListener('load', measure, true)
    return () => {
      resized.disconnect()
      drawn.disconnect()
      view.removeEventListener('load', measure, true)
    }
  }, [viewRef])
  return box
}
