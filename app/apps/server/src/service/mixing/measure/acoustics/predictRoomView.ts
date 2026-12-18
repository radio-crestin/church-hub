import { acousticsRequest } from './acousticsRequest'
import { ACOUSTICS_TIMEOUT_MS } from './acousticsTimeouts'
import { requireRoomGeometry } from './requireRoomGeometry'
import { roomForAcoustics } from './roomForAcoustics'
import type { Room } from '../../rooms/types'

/**
 * The room's predicted acoustics as the room views draw them
 * (acoustics.roomView): the prediction plus each surface's absorption, the
 * mode pressure and bass spread over the floor, the ray-traced decay and per
 * speaker its energy-time curve, clarity and critical distance.
 */
export function predictRoomView(room: Room): Promise<Record<string, unknown>> {
  requireRoomGeometry(room)
  return acousticsRequest<Record<string, unknown>>(
    'roomView',
    { room: roomForAcoustics(room) },
    ACOUSTICS_TIMEOUT_MS.roomView,
  )
}
