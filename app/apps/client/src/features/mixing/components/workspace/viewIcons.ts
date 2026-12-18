import {
  ListMusic,
  type LucideIcon,
  Settings,
  SlidersVertical,
  SquareTerminal,
  Video,
} from 'lucide-react'

import type { MixingView } from '../../types'

/** Each view's icon on the stripe. */
export const VIEW_ICONS: Partial<Record<MixingView, LucideIcon>> = {
  service: ListMusic,
  mixer: SlidersVertical,
  stream: Video,
  agents: SquareTerminal,
  settings: Settings,
}
