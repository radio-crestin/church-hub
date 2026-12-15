import { useState } from 'react'

const SIDEBAR_WIDTH_KEY = 'sidebar-width'

/** The narrowest the sidebar's names stay readable at, and the widest. */
export const SIDEBAR_MIN_WIDTH = 224
export const SIDEBAR_MAX_WIDTH = 400
/** Dragged narrower than this, the sidebar collapses to its icons. */
export const SIDEBAR_COLLAPSE_BELOW = 150

export function clampSidebarWidth(width: number): number {
  return Math.round(
    Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, width)),
  )
}

function savedWidth(): number | null {
  const saved = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY))
  return saved > 0 ? clampSidebarWidth(saved) : null
}

/**
 * The width the user dragged the sidebar to, saved on this device; null
 * while they never did (or reset it), when it fits its names.
 */
export function useSidebarWidth() {
  const [width, setWidthState] = useState(savedWidth)

  function setWidth(next: number) {
    const clamped = clampSidebarWidth(next)
    localStorage.setItem(SIDEBAR_WIDTH_KEY, String(clamped))
    setWidthState(clamped)
  }

  function resetWidth() {
    localStorage.removeItem(SIDEBAR_WIDTH_KEY)
    setWidthState(null)
  }

  return { width, setWidth, resetWidth }
}
