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
] as const

export type RoomTab = (typeof ROOM_TABS)[number]
