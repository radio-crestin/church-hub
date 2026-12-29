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

/** The room page's tabs, in order, each for one job, with the parts it has. */
export const ROOM_TABS = {
  plan: ['floor', 'view3d', 'pictures'],
  measure: ['measurement', 'acoustics'],
  ringout: ['ringout'],
  cables: ['cables'],
} as const

export type RoomTab = keyof typeof ROOM_TABS
export type RoomPart = (typeof ROOM_TABS)[RoomTab][number]

/** The smallest hit area of a marker or point a finger drags, in CSS pixels. */
export const MIN_HIT_PX = 44
