import { type RefObject, useEffect, useState } from 'react'

import type { WorkspacePanel } from '../types'

/** How long a section just shown is followed, while its height changes. */
const SETTLED_MS = 1000

/**
 * Scrolls a section just shown into sight: with several open on a short
 * window, their column is taller than the room it has. `ref` is the bar, which
 * stands beside the columns.
 */
export function useRevealSection(
  ref: RefObject<HTMLElement | null>,
  sections: WorkspacePanel[],
): (id: string) => void {
  const [revealing, setRevealing] = useState<string | null>(null)
  const isThere = sections.some(
    ({ id, section }) => id === revealing && section?.isShown,
  )
  useEffect(() => {
    if (!isThere) return
    const panel = ref.current?.parentElement?.querySelector(
      `[data-panel][id="${revealing}"]`,
    )
    if (!panel) return
    // It gets its height a moment later, when its column shares itself anew.
    const observer = new ResizeObserver(() =>
      panel.scrollIntoView({ block: 'nearest' }),
    )
    observer.observe(panel)
    const settled = setTimeout(() => setRevealing(null), SETTLED_MS)
    return () => {
      observer.disconnect()
      clearTimeout(settled)
    }
  }, [ref, isThere, revealing])
  return setRevealing
}
