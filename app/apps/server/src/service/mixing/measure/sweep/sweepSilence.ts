import { mixingLogger } from '../../logger'
import { roomGeometry } from '../../rooms/roomGeometry'
import type { Room } from '../../rooms/types'
import { predictAcoustics } from '../acoustics/predictAcoustics'

/** The shortest silence recorded after a sweep: a church's reverberation, when nothing better is known (s). */
const MIN_SILENCE_S = 3
/** The longest: a cathedral's reverberation is well under this (s). */
const MAX_SILENCE_S = 20
/** The impulse response runs this many times past the RT60, so its tail is in it. */
const RT60_MARGIN = 1.5

/** The longest RT60 of any band acoustics.predict predicts for the room (s), or null. */
async function longestPredictedRt60(room: Room): Promise<number | null> {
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
}

/**
 * The silence recorded after each sweep, which is how long the impulse
 * response is: 1.5 × the room's longest predicted RT60, at least 3 s (a
 * room with no model, or a prediction that failed, gets 3 s).
 */
export async function sweepSilence(room: Room): Promise<number> {
  if (!roomGeometry(room)) return MIN_SILENCE_S
  const rt60 = await longestPredictedRt60(room).catch((error: unknown) => {
    mixingLogger.warn(
      'measure: no predicted RT60, the sweeps record 3 s of decay',
      {
        roomId: room.id,
        error: String(error),
      },
    )
    return null
  })
  const silence = rt60 === null ? MIN_SILENCE_S : RT60_MARGIN * rt60
  return (
    Math.round(Math.min(MAX_SILENCE_S, Math.max(MIN_SILENCE_S, silence)) * 10) /
    10
  )
}
