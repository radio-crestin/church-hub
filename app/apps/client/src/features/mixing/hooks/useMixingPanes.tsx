import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'

import type { WorkspaceControl } from '~/features/workspace'
import { type PaneLayout, type PaneTab, usePaneLayout } from './usePaneLayout'
import type { MixingPane, MixingView } from '../types'

interface MixingPanes {
  /** The panes shown in this view (a tab each on a narrow screen), and not in a column dragged shut. What the bar shows. */
  layout: PaneLayout
  /** The panes open in this view (the workspace renders them, even in a column dragged shut). */
  open: PaneLayout
  /** Shows a pane (bringing its column back when it was dragged shut, or opening its tab) or hides it; `open` forces one. */
  toggle: (pane: MixingPane, open?: boolean) => void
  tab: PaneTab
  setTab: (tab: PaneTab) => void
  onHiddenPanelsChange: (panelIds: string[]) => void
  workspaceRef: RefObject<WorkspaceControl | null>
}

const MixingPanesContext = createContext<MixingPanes | null>(null)

interface MixingPanesProviderProps {
  view: MixingView
  isWide: boolean
  children: ReactNode
}

/**
 * The workspace's panes, for the page and for what opens one from inside a
 * view (a snapshot opening Changes). One state for the bar, the shortcuts and
 * the workspace's divider: a pane in a column dragged shut is hidden, and
 * showing it again brings the column back.
 */
export function MixingPanesProvider({
  view,
  isWide,
  children,
}: MixingPanesProviderProps) {
  const panes = usePaneLayout(view, isWide)
  const [hidden, setHidden] = useState<string[]>([])
  const [showing, setShowing] = useState<MixingPane | null>(null)
  const workspaceRef = useRef<WorkspaceControl | null>(null)

  const shownNow = (pane: MixingPane) =>
    panes.layout[pane] && !(isWide && hidden.includes(pane))
  const layout: PaneLayout = {
    browser: shownNow('browser'),
    detail: shownNow('detail'),
    changes: shownNow('changes'),
    agent: shownNow('agent'),
  }

  const toggle = (pane: MixingPane, open?: boolean) => {
    if (!isWide) {
      panes.toggle(pane, open)
      return
    }
    if (!(open ?? !layout[pane])) {
      panes.toggle(pane, false)
      return
    }
    if (!panes.layout[pane]) panes.toggle(pane, true)
    setShowing(pane)
  }

  // Once the pane is in the workspace, its column opens if it was shut.
  useEffect(() => {
    if (!showing) return
    workspaceRef.current?.showPanel(showing)
    setShowing(null)
  }, [showing])

  return (
    <MixingPanesContext.Provider
      value={{
        layout,
        open: panes.layout,
        toggle,
        tab: panes.tab,
        setTab: panes.setTab,
        onHiddenPanelsChange: setHidden,
        workspaceRef,
      }}
    >
      {children}
    </MixingPanesContext.Provider>
  )
}

/** The panes, or null on a page that has none (a mixer's own in Settings). */
export const useMixingPanesHere = () => useContext(MixingPanesContext)

export function useMixingPanes(): MixingPanes {
  const panes = useContext(MixingPanesContext)
  if (!panes) throw new Error('useMixingPanes needs a MixingPanesProvider')
  return panes
}
