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
import { usePersistedStore } from './usePersistedStore'
import type { MixingPane, MixingView } from '../types'
import { openPanesSetting } from '../utils/mixingSettings'
import { panesOpenIn, withPane } from '../utils/openPanes'

interface MixingPanes {
  /** Whether a pane is on screen in this view (not in a column dragged shut). What the bar shows. */
  isOpen: (pane: MixingPane) => boolean
  /** The panes open in this view (the workspace renders them, even in a column dragged shut); on a narrow screen the one in the sheet. */
  open: MixingPane[]
  /** Shows a pane (bringing its column back when it was dragged shut) or hides it; `show` forces one. One side pane is open at a time. */
  toggle: (pane: MixingPane, show?: boolean) => void
  /** Shows a pane around another of Mixer's pages, for a link that opens that page. */
  openIn: (view: MixingView, pane: MixingPane) => void
  /** Closes the sheet of a narrow screen; around a wide one the panes stay. */
  closeSheet: () => void
  onHiddenPanelsChange: (panelIds: string[]) => void
  workspaceRef: RefObject<WorkspaceControl | null>
}

const MixingPanesContext = createContext<MixingPanes | null>(null)

interface MixingPanesProviderProps {
  view: MixingView
  /** The panes sit around the view, as they were left on this device. Narrower, one covers it as a sheet, until it is closed. */
  isWide: boolean
  children: ReactNode
}

/**
 * The panes around Mixer's pages, closed until someone asks for one. One state
 * for the bar, the shortcuts, what opens a pane from inside a page (a strip's
 * name, a snapshot compared) and the workspace's divider: a pane in a column
 * dragged shut is hidden, and showing it again brings the column back.
 */
export function MixingPanesProvider({
  view,
  isWide,
  children,
}: MixingPanesProviderProps) {
  const [chosen, setChosen] = usePersistedStore(openPanesSetting)
  const [sheet, setSheet] = useState<{
    view: MixingView
    pane: MixingPane
  } | null>(null)
  const [hidden, setHidden] = useState<string[]>([])
  const [showing, setShowing] = useState<MixingPane | null>(null)
  const workspaceRef = useRef<WorkspaceControl | null>(null)

  // The sheet goes with its page.
  const inSheet = !isWide && sheet?.view === view ? [sheet.pane] : []
  const open = isWide ? panesOpenIn(view, chosen) : inSheet
  const isOpen = (pane: MixingPane) =>
    open.includes(pane) && !(isWide && hidden.includes(pane))

  const openIn = (page: MixingView, pane: MixingPane) => {
    if (!isWide) {
      setSheet({ view: page, pane })
      return
    }
    setChosen(withPane(openPanesSetting.get(), page, pane, true))
    setShowing(pane)
  }

  const toggle = (pane: MixingPane, show = !isOpen(pane)) => {
    if (show) openIn(view, pane)
    else if (isWide)
      setChosen(withPane(openPanesSetting.get(), view, pane, false))
    else setSheet(null)
  }

  // Once the pane is in the workspace, its column opens if it was shut.
  const isThere = showing !== null && open.includes(showing)
  useEffect(() => {
    if (!isThere || !showing) return
    workspaceRef.current?.showPanel(showing)
    setShowing(null)
  }, [isThere, showing])

  return (
    <MixingPanesContext.Provider
      value={{
        isOpen,
        open,
        toggle,
        openIn,
        closeSheet: () => setSheet(null),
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
