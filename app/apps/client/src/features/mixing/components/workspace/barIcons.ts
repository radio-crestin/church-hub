import { History, PanelBottom, PanelLeft, PanelRight } from 'lucide-react'

import type { MixingPane } from '../../types'

/** The panes that can be shown or hidden, in the order the bar names them. */
export const PANES: MixingPane[] = ['browser', 'detail', 'changes', 'agent']

export const PANE_ICONS = {
  browser: PanelLeft,
  detail: PanelBottom,
  changes: History,
  agent: PanelRight,
}
