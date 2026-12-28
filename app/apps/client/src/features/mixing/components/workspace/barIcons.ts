import { AudioWaveform, History, Library, Sparkles } from 'lucide-react'

import type { MixingPane } from '../../types'

/** The panes that can be shown or hidden, in the order the bar names them. */
export const PANES: MixingPane[] = ['browser', 'detail', 'changes', 'agent']

/** Those used often, in the bar itself; the others are in More. */
export const BAR_PANES: MixingPane[] = ['changes', 'agent']

export const PANE_ICONS = {
  browser: Library,
  detail: AudioWaveform,
  changes: History,
  agent: Sparkles,
}
