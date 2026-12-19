/** The shortest silence recorded after a sweep: a church's reverberation, when nothing better is known (s). */
const MIN_SILENCE_S = 3
/** The longest: a cathedral's reverberation is well under this (s). */
const MAX_SILENCE_S = 20
/** The impulse response runs this many times past the RT60, so its tail is in it. */
const RT60_MARGIN = 1.5

/**
 * The silence recorded after each sweep, which is how long the impulse
 * response is: 1.5 × the room's longest predicted RT60 (predictedRt60), at
 * least 3 s (a room with no prediction gets 3 s).
 */
export function sweepSilence(rt60: number | null): number {
  const silence = rt60 === null ? MIN_SILENCE_S : RT60_MARGIN * rt60
  return (
    Math.round(Math.min(MAX_SILENCE_S, Math.max(MIN_SILENCE_S, silence)) * 10) /
    10
  )
}
