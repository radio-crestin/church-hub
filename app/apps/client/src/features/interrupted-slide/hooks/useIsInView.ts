import { type RefObject, useEffect, useState } from 'react'

/**
 * Whether the element shows: not in a column closed to nothing, scrolled
 * away or hidden. Taken as shown until the browser has looked, so what
 * stands in for it doesn't flash as the page opens.
 */
export function useIsInView(ref: RefObject<Element | null>): boolean {
  const [isInView, setIsInView] = useState(true)
  useEffect(() => {
    if (!ref.current) return
    const observer = new IntersectionObserver(
      (entries) => setIsInView((entries.at(-1)?.intersectionRatio ?? 0) >= 0.5),
      { threshold: 0.5 },
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [ref])
  return isInView
}
