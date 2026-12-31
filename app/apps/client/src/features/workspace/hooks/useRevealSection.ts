import { type RefObject, useEffect, useState } from 'react'

import type { WorkspacePanel } from '../types'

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
    if (!isThere || !revealing) return
    ref.current?.parentElement
      ?.querySelector(`[data-panel][id="${revealing}"]`)
      ?.scrollIntoView({ block: 'nearest' })
    setRevealing(null)
  }, [ref, isThere, revealing])
  return setRevealing
}
