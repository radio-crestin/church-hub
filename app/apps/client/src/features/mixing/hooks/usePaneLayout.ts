import { useCallback, useState } from 'react'

import { usePersistedStore } from './usePersistedStore'
import type { MixingPane, MixingView } from '../types'
import {
  panesSetting,
  paneTabsSetting,
  type ToggledPanes,
} from '../utils/mixingSettings'

export type PaneLayout = Record<MixingPane, boolean>

/** What each view opens with: the browser beside the service and the effects, Detail under the desk, Changes on the right of both. */
export const DEFAULT_PANES: Record<MixingView, PaneLayout> = {
  service: { browser: true, detail: false, changes: true, agent: false },
  mixer: { browser: false, detail: true, changes: true, agent: false },
  console: { browser: false, detail: false, changes: true, agent: false },
  recordings: { browser: false, detail: false, changes: false, agent: false },
  rooms: { browser: false, detail: false, changes: false, agent: false },
  stream: { browser: true, detail: false, changes: false, agent: false },
  settings: { browser: false, detail: false, changes: false, agent: false },
  agents: { browser: false, detail: false, changes: true, agent: false },
}

/** On a phone or a narrow window, the view and each pane are tabs: the view's, or a pane's. */
export type PaneTab = 'view' | MixingPane

const withPane = (
  toggled: ToggledPanes,
  view: MixingView,
  pane: MixingPane,
  open: boolean,
): ToggledPanes => ({
  ...toggled,
  [view]: { ...toggled[view], [pane]: open },
})

/** The panes open beside a view on a wide screen, as remembered on this device. */
export function widePanes(toggled: ToggledPanes, view: MixingView): PaneLayout {
  return { ...DEFAULT_PANES[view], ...toggled[view] }
}

/** The panes that have a tab beside a view on a narrow screen: all, until one is hidden there. */
function tabbedPanes(toggled: ToggledPanes, view: MixingView): PaneLayout {
  return {
    browser: true,
    detail: true,
    changes: true,
    agent: true,
    ...toggled[view],
  }
}

/**
 * The panes shown in a view, remembered per view on this device. `isWide`:
 * they sit around the view, where the workspace puts them (Edit layout;
 * Settings › Mixing › Layout shows them too). Narrower, the view and the
 * panes are tabs, and a hidden pane has none.
 */
export function usePaneLayout(view: MixingView, isWide: boolean) {
  const [open, setOpen] = usePersistedStore(panesSetting)
  const [tabs, setTabs] = usePersistedStore(paneTabsSetting)
  const [chosenTab, setTab] = useState<PaneTab>('view')
  const layout = isWide ? widePanes(open, view) : tabbedPanes(tabs, view)
  const tab = chosenTab === 'view' || layout[chosenTab] ? chosenTab : 'view'

  /** Shows or hides a pane; on a narrow screen, showing one opens its tab, and without `open` it goes to its tab or back to the view. */
  const toggle = useCallback(
    (pane: MixingPane, show?: boolean) => {
      if (isWide) {
        const current = panesSetting.get()
        setOpen(
          withPane(
            current,
            view,
            pane,
            show ?? !widePanes(current, view)[pane],
          ),
        )
        return
      }
      setTabs(withPane(paneTabsSetting.get(), view, pane, show !== false))
      if (show === false) return
      setTab((current) =>
        show === undefined && current === pane ? 'view' : pane,
      )
    },
    [view, isWide, setOpen, setTabs],
  )

  return { layout, toggle, tab, setTab }
}

/** Sets whether a pane opens beside a view on a wide screen (Settings › Mixing › Layout). */
export function setWidePane(
  view: MixingView,
  pane: MixingPane,
  open: boolean,
): void {
  panesSetting.set(withPane(panesSetting.get(), view, pane, open))
}
