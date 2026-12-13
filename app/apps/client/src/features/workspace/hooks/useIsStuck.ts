import { type RefObject, useEffect, useState } from 'react'

/**
 * Whether a sticky element has left its place in the page: the 1px sentinel
 * just above it scrolls on while it stays. Measured on every scroll rather
 * than against the screen's top, since it may stick lower (under a header).
 */
export function useIsStuck(
  sentinelRef: RefObject<HTMLElement | null>,
  stickyRef: RefObject<HTMLElement | null>,
): boolean {
  const [stuck, setStuck] = useState(false)

  useEffect(() => {
    let frame = 0
    const measure = () => {
      frame = 0
      const sentinel = sentinelRef.current
      const sticky = stickyRef.current
      if (!sentinel || !sticky) return
      setStuck(
        sentinel.getBoundingClientRect().bottom <
          sticky.getBoundingClientRect().top,
      )
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure)
    }
    measure()
    // Scroll events don't bubble: caught on the way down, from any area.
    document.addEventListener('scroll', onScroll, {
      capture: true,
      passive: true,
    })
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true })
      cancelAnimationFrame(frame)
    }
  }, [sentinelRef, stickyRef])

  return stuck
}
