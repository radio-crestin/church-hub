import { useCallback, useState } from 'react'

import { usePersistedStore } from './usePersistedStore'
import type { MixingPane, MixingView } from '../types'
import { panesSetting, type ToggledPanes } from '../utils/mixingSettings'

export type PaneLayout = Record<MixingPane, boolean>

/** What each view opens with: the browser beside the service, Detail under the desk, Changes on the right of both. */
export const DEFAULT_PANES: Record<MixingView, PaneLayout> = {
  service: {
    browser: true,
    detail: false,
    changes: true,
    agent: false,
    recordings: false,
  },
  mixer: {
    browser: false,
    detail: true,
    changes: true,
    agent: false,
    recordings: false,
  },
  recordings: {
    browser: false,
    detail: false,
    changes: false,
    agent: false,
    recordings: false,
  },
  stream: {
    browser: false,
    detail: false,
    changes: false,
    agent: false,
    recordings: false,
  },
  settings: {
    browser: false,
    detail: false,
    changes: false,
    agent: false,
    recordings: false,
  },
  agents: {
    browser: false,
    detail: false,
    changes: true,
    agent: false,
    recordings: false,
  },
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

/**
 * The panes open in a view. `isWide`: panes sit around the view, where the
 * workspace puts them (Edit layout), and which are open is remembered per
 * view on this device (Settings › Mixing › Layout shows them too). Narrower,
 * the view and the panes are tabs: a pane "open" is its tab chosen.
 */
export function usePaneLayout(view: MixingView, isWide: boolean) {
  const [stored, setStored] = usePersistedStore(panesSetting)
  const [tab, setTab] = useState<PaneTab>('view')
  const layout: PaneLayout = isWide
    ? widePanes(stored, view)
    : {
        browser: tab === 'browser',
        detail: tab === 'detail',
        changes: tab === 'changes',
        agent: tab === 'agent',
        recordings: tab === 'recordings',
      }

  const toggle = useCallback(
    (pane: MixingPane, open?: boolean) => {
      if (!isWide) {
        setTab((current) => ((open ?? current !== pane) ? pane : 'view'))
        return
      }
      const current = panesSetting.get()
      setStored(
        withPane(current, view, pane, open ?? !widePanes(current, view)[pane]),
      )
    },
    [view, isWide, setStored],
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
