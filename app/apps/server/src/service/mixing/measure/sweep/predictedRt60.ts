import { mixingLogger } from '../../logger'
import { roomGeometry } from '../../rooms/roomGeometry'
import type { Room } from '../../rooms/types'
import { predictAcoustics } from '../acoustics/predictAcoustics'

/**
 * The longest RT60 of any band acoustics.predict predicts for the room (s);
 * null for a room with no model, or when the prediction failed (logged).
 */
export async function predictedRt60(room: Room): Promise<number | null> {
  if (!roomGeometry(room)) return null
  try {
    const prediction = await predictAcoustics(room)
    const predicted = (
      prediction.room as
        | { predictedRt60?: { bands?: Record<string, number | null> } }
        | undefined
    )?.predictedRt60
    const bands = Object.values(predicted?.bands ?? {}).filter(
      (s): s is number => typeof s === 'number' && Number.isFinite(s),
    )
    return bands.length > 0 ? Math.max(...bands) : null
  } catch (error) {
    mixingLogger.warn('measure: no predicted RT60 for the room', {
      roomId: room.id,
      error: String(error),
    })
    return null
  }
}
