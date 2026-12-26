import {
  Bot,
  Cast,
  Church,
  Disc,
  DoorOpen,
  type LucideIcon,
  Route,
  SlidersVertical,
} from 'lucide-react'

import type { MixingView } from '../../types'

/** What each of Mixing's views shows in a sidebar collapsed to icons. */
export const MIXING_VIEW_ICONS: Record<MixingView, LucideIcon> = {
  mixer: SlidersVertical,
  service: Church,
  console: Route,
  recordings: Disc,
  rooms: DoorOpen,
  stream: Cast,
  agents: Bot,
}
