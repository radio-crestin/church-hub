import { PAGE_AREA_SELECTOR } from './measurePageArea'

/**
 * Calls `onChange` whenever the page area changes: the window resized or went
 * fullscreen, the sidebar collapsed or changed width. At most once a frame.
 * Returns the function that stops following.
 */
export function followPageArea(onChange: () => void): () => void {
  let frame = 0
  const schedule = () => {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      onChange()
    })
  }

  const observer = new ResizeObserver(schedule)
  const area = document.querySelector(PAGE_AREA_SELECTOR)
  if (area) observer.observe(area)
  window.addEventListener('resize', schedule)

  return () => {
    observer.disconnect()
    window.removeEventListener('resize', schedule)
    cancelAnimationFrame(frame)
  }
}
