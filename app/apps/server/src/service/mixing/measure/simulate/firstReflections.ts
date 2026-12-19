import type { Arrival } from './types'
import type { RoomDimensions, Vec3 } from '../../rooms/types'

/** The speed of sound (m/s), as the analysis takes it. */
export const SPEED_OF_SOUND = 343
/**
 * What comes back off a surface, against the direct sound at the same
 * distance: what the surface keeps (a church's plaster, wood and glass) and
 * the speaker sending less to the side, up and back than to the front.
 */
const REFLECTED = 0.35

/**
 * The six first-order reflections in a box room (x across the width, y
 * along the length, z up, from a corner on the floor): the speaker mirrored
 * in each wall, the floor and the ceiling, each arriving from its image's
 * distance, quieter by its distance and by what the surface keeps.
 */
export function firstReflections(
  room: RoomDimensions,
  speaker: Vec3,
  mic: Vec3,
  directGainAt1m: number,
): Arrival[] {
  const images: Vec3[] = [
    { ...speaker, x: -speaker.x },
    { ...speaker, x: 2 * room.width - speaker.x },
    { ...speaker, y: -speaker.y },
    { ...speaker, y: 2 * room.length - speaker.y },
    { ...speaker, z: -speaker.z },
    { ...speaker, z: 2 * room.height - speaker.z },
  ]
  return images.map((image) => {
    const distance = Math.hypot(
      image.x - mic.x,
      image.y - mic.y,
      image.z - mic.z,
    )
    return {
      delayMs: (distance / SPEED_OF_SOUND) * 1000,
      gain: (REFLECTED * directGainAt1m) / distance,
    }
  })
}
