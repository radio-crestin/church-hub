import { positionWarnings } from '../../rooms/positionWarnings'
import { sharedOutput } from '../../rooms/sharedOutput'
import type { Room } from '../../rooms/types'

/** The value plus the positions outside the room, and a shared mix when this speaker has one. */
export function withPositionCheck<T extends { id?: string }>(
  value: T,
  room: Room,
) {
  const warnings = positionWarnings(room)
  const shared = value.id ? sharedOutput(room, value.id) : null
  return {
    ...value,
    ...(warnings.length > 0 && { positionWarnings: warnings }),
    ...(shared && { sharedOutput: shared }),
  }
}
