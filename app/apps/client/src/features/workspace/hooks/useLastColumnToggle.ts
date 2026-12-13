import { useState } from 'react'
import { type PanelSize, usePanelRef } from 'react-resizable-panels'

/** The narrowest a column may be dragged to before it hides (Workspace's minSize). */
export const COLUMN_MIN_PERCENT = 10

/**
 * The hide/show button of a page's last column (the side panels on most
 * pages), on the divider before it. Shown again, the column gets back the
 * width it had, or `openSize` when it has none (it opened hidden).
 */
export function useLastColumnToggle(openSize: string | undefined) {
  const panelRef = usePanelRef()
  const [collapsed, setCollapsed] = useState(false)

  const onResize = (size: PanelSize) => setCollapsed(size.asPercentage === 0)

  const toggle = () => {
    const panel = panelRef.current
    if (!panel) return
    if (!panel.isCollapsed()) {
      panel.collapse()
      return
    }
    panel.expand()
    // With no width to go back to, expand() stops at the minimum.
    if (openSize && panel.getSize().asPercentage <= COLUMN_MIN_PERCENT) {
      panel.resize(openSize)
    }
  }

  return { panelRef, collapsed, onResize, toggle }
}
