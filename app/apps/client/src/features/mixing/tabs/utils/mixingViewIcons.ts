import {
  Bot,
  Cast,
  Disc,
  DoorOpen,
  type LucideIcon,
  Route,
  SlidersVertical,
} from 'lucide-react'

import type { MixingView } from '../../types'

/** Each of Mixer's pages as an icon. */
export const MIXING_VIEW_ICONS: Record<MixingView, LucideIcon> = {
  mixer: SlidersVertical,
  console: Route,
  recordings: Disc,
  rooms: DoorOpen,
  stream: Cast,
  agents: Bot,
}
