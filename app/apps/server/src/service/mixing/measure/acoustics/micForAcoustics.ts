import type { MicPosition } from '../../rooms/types'

/** A mic position as the room-acoustics maths reads it. */
export function micForAcoustics(mic: MicPosition) {
  return {
    id: mic.id,
    name: mic.name,
    position: mic.position,
    ...(mic.primary && { primary: true }),
  }
}
