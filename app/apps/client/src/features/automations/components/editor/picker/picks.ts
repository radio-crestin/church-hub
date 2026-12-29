import {
  Activity,
  Ellipsis,
  Headphones,
  Layers,
  type LucideIcon,
  SlidersVertical,
  Sparkles,
} from 'lucide-react'

import type { StripKind } from '~/features/mixing/types'

/** The ways to look for a setting, in words a volunteer knows. */
export type PickId =
  | 'hears'
  | 'tone'
  | 'dynamics'
  | 'effects'
  | 'groups'
  | 'any'

export interface Pick {
  id: PickId
  icon: LucideIcon
  /** The strips it is a setting of; none for an effect. */
  strips: StripKind[]
  /** Which of their settings it offers. */
  offers: (param: string) => boolean
}

const STRIPS_WITH_A_TONE: StripKind[] = [
  'channel',
  'auxin',
  'fxreturn',
  'bus',
  'matrix',
  'extramain',
  'main',
]

const isMuteOrVolume = (param: string) => param === 'on' || param === 'level'

export const PICKS: Pick[] = [
  {
    id: 'hears',
    icon: Headphones,
    strips: ['channel'],
    offers: isMuteOrVolume,
  },
  {
    id: 'groups',
    icon: Layers,
    strips: [
      'dca',
      'fxreturn',
      'auxin',
      'bus',
      'fxsend',
      'matrix',
      'extramain',
      'main',
    ],
    offers: isMuteOrVolume,
  },
  {
    id: 'effects',
    icon: Sparkles,
    strips: [],
    offers: (param) => /^par\/\d+$/.test(param),
  },
  {
    id: 'tone',
    icon: SlidersVertical,
    strips: STRIPS_WITH_A_TONE,
    offers: (param) => /^g?eq\//.test(param),
  },
  {
    id: 'dynamics',
    icon: Activity,
    strips: ['channel', 'bus', 'matrix', 'extramain', 'main'],
    offers: (param) => /^(dyn|gate)\//.test(param),
  },
  {
    id: 'any',
    icon: Ellipsis,
    strips: [...STRIPS_WITH_A_TONE, 'fxsend', 'dca'],
    offers: () => true,
  },
]
