import type { SpeakerRole } from './types'

export const SPEAKER_ROLES: readonly SpeakerRole[] = [
  'main-left',
  'main-right',
  'center',
  'sub',
  'fill',
  'monitor',
  'surround-left',
  'surround-right',
  'other',
]

/** The room page's tabs, in order. */
export const ROOM_TABS = [
  'plan',
  'view3d',
  'pictures',
  'acoustics',
  'measurement',
  'ringout',
] as const

export type RoomTab = (typeof ROOM_TABS)[number]

/** The smallest hit area of a marker or point a finger drags, in CSS pixels. */
export const MIN_HIT_PX = 44
