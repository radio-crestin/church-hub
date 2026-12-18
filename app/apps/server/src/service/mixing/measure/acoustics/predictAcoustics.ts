import { acousticsRequest } from './acousticsRequest'
import { ACOUSTICS_TIMEOUT_MS } from './acousticsTimeouts'
import { requireRoomGeometry } from './requireRoomGeometry'
import { roomForAcoustics } from './roomForAcoustics'
import type { Prediction } from './types'
import type { Room } from '../../rooms/types'

/**
 * The room's acoustics predicted from its 3D model and materials alone
 * (acoustics.predict): modes, each speaker's early reflections at the
 * position it serves, RT60 and placement advice. `rt60` overrides the
 * low-frequency RT60 the bass predictions assume.
 */
export function predictAcoustics(
  room: Room,
  rt60?: number,
): Promise<Prediction> {
  requireRoomGeometry(room)
  return acousticsRequest<Prediction>(
    'predict',
    { room: roomForAcoustics(room), ...(rt60 !== undefined && { rt60 }) },
    ACOUSTICS_TIMEOUT_MS.predict,
  )
}
