import {
  AudioWaveform,
  History,
  ListChecks,
  type LucideIcon,
  Sparkles,
} from 'lucide-react'

import type { MixingPane } from '../../types'

/** The panes at the right of the faders, by name in the bar, or in More when it has no room. */
export const BAR_PANES = ['changes', 'agent'] as const satisfies MixingPane[]

export type BarPane = (typeof BAR_PANES)[number]

export const PANE_ICONS: Record<MixingPane, LucideIcon> = {
  detail: AudioWaveform,
  changes: History,
  agent: Sparkles,
  guides: ListChecks,
}
