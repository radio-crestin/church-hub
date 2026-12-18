import { positionWarnings } from '../../rooms/positionWarnings'
import { sharedOutput } from '../../rooms/sharedOutput'
import type { Room } from '../../rooms/types'

/** The value plus the positions outside the room, and a shared mix when this speaker has one. */
export function withPositionCheck<T extends object>(
  value: T,
  room: Room,
  speakerId?: string,
) {
  const warnings = positionWarnings(room)
  const shared = speakerId ? sharedOutput(room, speakerId) : null
  return {
    ...value,
    ...(warnings.length > 0 && { positionWarnings: warnings }),
    ...(shared && { sharedOutput: shared }),
  }
}
