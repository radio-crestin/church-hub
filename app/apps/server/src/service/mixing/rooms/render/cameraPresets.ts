import type { Vec3 } from '../types'

export const VIEW_PRESETS = [
  'front',
  'back',
  'left',
  'right',
  'top',
  'iso',
  'mix-position',
] as const
export type ViewPreset = (typeof VIEW_PRESETS)[number]

/** What a screenshot's camera is asked to be. */
export interface CameraRequest {
  view?: ViewPreset
  /** Around the room: 0 = behind the listening position (facing the front wall), 90 = on the right, 180 = at the front. */
  azimuthDeg?: number
  /** Above the horizon: 0 = level, 90 = straight down. */
  elevationDeg?: number
  /** Metres from the room's centre; default: the whole room fits the picture. */
  distanceM?: number
  /** The mic position mix-position looks from (default: the primary one). */
  micPositionId?: string
}

/** A camera in room coordinates (metres, z up). */
export interface RoomCamera {
  eye: Vec3
  target: Vec3
  /** Vertical field of view, degrees. */
  fovDeg: number
  /** What the camera is, in words, e.g. "front: … (azimuth 0°, elevation 20°, 9.1 m from the centre)". */
  description: string
}

export const FOV_DEG = 40
export const MIX_FOV_DEG = 75
export const EAR_HEIGHT_M = 1.2

const deg = (radians: number) => (radians * 180) / Math.PI

/** Azimuth and elevation of each preset that looks at the room from outside. */
export const ORBIT: Record<
  Exclude<ViewPreset, 'mix-position'>,
  { azimuthDeg: number; elevationDeg: number; words: string }
> = {
  front: {
    azimuthDeg: 0,
    elevationDeg: 20,
    words: 'facing the front wall, from behind the listening position',
  },
  back: {
    azimuthDeg: 180,
    elevationDeg: 20,
    words: 'facing the back wall, from the front',
  },
  left: {
    azimuthDeg: 90,
    elevationDeg: 20,
    words: 'facing the left wall, from the right',
  },
  right: {
    azimuthDeg: -90,
    elevationDeg: 20,
    words: 'facing the right wall, from the left',
  },
  top: {
    azimuthDeg: 0,
    elevationDeg: 89.9,
    words: 'from above, the front wall at the top',
  },
  iso: {
    azimuthDeg: deg(Math.atan2(0.5, 1)),
    elevationDeg: deg(Math.atan2(0.42, Math.hypot(0.5, 1))),
    words: 'from behind and to the right, above the room',
  },
}
