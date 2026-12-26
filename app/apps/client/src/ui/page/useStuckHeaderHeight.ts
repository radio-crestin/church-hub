import { useLayoutEffect, useRef } from 'react'

/**
 * Keeps `--page-header-height` on the page's scrolling area (AppLayout's
 * `data-page-scroll`) at this header's height, so what sticks under it on a
 * tablet (WorkspaceTabs' pinned panels) stops below it instead of behind it.
 * A header inside such a panel's tab isn't above it, so it says nothing; nor
 * does a phone's bar, which is outside that area.
 */
export function useStuckHeaderHeight<T extends HTMLElement>() {
  const ref = useRef<T>(null)

  useLayoutEffect(() => {
    const header = ref.current
    const area = header?.closest<HTMLElement>('[data-page-scroll]')
    if (!header || !area || header.closest('[data-below-pinned]')) return
    const observer = new ResizeObserver(() =>
      area.style.setProperty(
        '--page-header-height',
        `${header.offsetHeight}px`,
      ),
    )
    observer.observe(header)
    return () => {
      observer.disconnect()
      area.style.removeProperty('--page-header-height')
    }
  }, [])

  return ref
}
