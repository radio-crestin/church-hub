import { type RefObject, useEffect, useState } from 'react'

import type { WorkspaceControl } from './useCollapsedColumns'
import type { WorkspacePanel, WorkspaceSection } from '../types'

/**
 * A section can share its column with a panel that hides the whole of it (the
 * preview, with Muzică and Versiuni under it). For the bar such a section is
 * hidden too, and a click brings back its column with it.
 */
export function useShutColumns(
  control: RefObject<WorkspaceControl>,
  panels: WorkspacePanel[],
) {
  const [shutIds, setShutIds] = useState<string[]>([])
  const [showing, setShowing] = useState<string | null>(null)

  // Once the section is in its column, the column opens if it was shut.
  const isThere =
    showing !== null &&
    panels.some(({ id, section }) => id === showing && section?.isShown)
  useEffect(() => {
    if (!isThere || !showing) return
    control.current.showPanel(showing)
    setShowing(null)
  }, [control, isThere, showing])

  const asSeen = (panel: WorkspacePanel): WorkspacePanel => {
    if (!panel.section) return panel
    const { isShown, setShown } = panel.section
    const section: WorkspaceSection = {
      ...panel.section,
      isShown: isShown && !shutIds.includes(panel.id),
      setShown: (show) => {
        setShown(show)
        if (show) setShowing(panel.id)
      },
    }
    return { ...panel, section }
  }

  return { asSeen, setShutIds }
}
