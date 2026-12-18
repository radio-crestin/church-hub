import { useCallback, useState } from 'react'

import { usePersistedStore } from './usePersistedStore'
import type { MixingPane, MixingView } from '../types'
import { panesSetting, type ToggledPanes } from '../utils/mixingSettings'

export type PaneLayout = Record<MixingPane, boolean>

/** What each view opens with: the browser beside the service, the device chain under the desk. */
export const DEFAULT_PANES: Record<MixingView, PaneLayout> = {
  service: { browser: true, detail: false, agent: false },
  mixer: { browser: false, detail: true, agent: false },
  changes: { browser: false, detail: false, agent: false },
  recordings: { browser: false, detail: false, agent: false },
  rooms: { browser: false, detail: false, agent: false },
  stream: { browser: false, detail: false, agent: false },
  setup: { browser: false, detail: false, agent: false },
  // The right side is kept for the Changes pane (CH-280).
  terminals: { browser: false, detail: false, agent: false },
}

/** On a phone or a narrow window a pane is a sheet over the view: none opens by itself. */
const CLOSED: PaneLayout = { browser: false, detail: false, agent: false }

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
 * The panes open in a view. `isWide`: panes sit beside the view and are
 * remembered per view on this device (Settings › Mixing › Layout shows them too).
 * Narrower, a pane is a sheet: it stays open only until the page is left.
 */
export function usePaneLayout(view: MixingView, isWide: boolean) {
  const [stored, setStored] = usePersistedStore(panesSetting)
  const [sheets, setSheets] = useState<ToggledPanes>({})
  const layout: PaneLayout = isWide
    ? widePanes(stored, view)
    : { ...CLOSED, ...sheets[view] }

  const toggle = useCallback(
    (pane: MixingPane, open?: boolean) => {
      if (!isWide) {
        setSheets((current) =>
          withPane(
            current,
            view,
            pane,
            open ?? !{ ...CLOSED, ...current[view] }[pane],
          ),
        )
        return
      }
      const current = panesSetting.get()
      setStored(
        withPane(current, view, pane, open ?? !widePanes(current, view)[pane]),
      )
    },
    [view, isWide, setStored],
  )

  return { layout, toggle }
}

/** Sets whether a pane opens beside a view on a wide screen (Settings › Mixing › Layout). */
export function setWidePane(
  view: MixingView,
  pane: MixingPane,
  open: boolean,
): void {
  panesSetting.set(withPane(panesSetting.get(), view, pane, open))
}
