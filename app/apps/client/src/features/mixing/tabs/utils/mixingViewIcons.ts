import {
  Bot,
  Disc,
  DoorOpen,
  type LucideIcon,
  SlidersVertical,
} from 'lucide-react'

import type { MixingView } from '../../types'

/** Each of Mixer's pages as an icon. */
export const MIXING_VIEW_ICONS: Record<MixingView, LucideIcon> = {
  mixer: SlidersVertical,
  recordings: Disc,
  rooms: DoorOpen,
  agents: Bot,
}
