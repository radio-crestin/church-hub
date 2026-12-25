import {
  History,
  ListFilter,
  PanelBottom,
  PanelLeft,
  PanelRight,
  VolumeX,
} from 'lucide-react'

import type { MixingPane } from '../../types'

/** The panes that can be shown or hidden, in the order the bar lists them. */
export const PANES: MixingPane[] = ['browser', 'detail', 'changes', 'agent']

export const PANE_ICONS = {
  browser: PanelLeft,
  detail: PanelBottom,
  changes: History,
  agent: PanelRight,
}

export const SECTION_ICONS = { muteGroups: VolumeX, spill: ListFilter }
