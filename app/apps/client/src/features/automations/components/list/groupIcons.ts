import {
  CalendarDays,
  Clapperboard,
  CloudCog,
  type LucideIcon,
  Monitor,
  SlidersHorizontal,
} from 'lucide-react'

import type { AutomationType } from '../../types'

export const GROUP_ICONS: Record<AutomationType, LucideIcon> = {
  mixer: SlidersHorizontal,
  scenes: Clapperboard,
  presentations: CalendarDays,
  screens: Monitor,
  background: CloudCog,
}
