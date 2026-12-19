import { firstReflections, SPEED_OF_SOUND } from './firstReflections'
import { seedOf } from './seededNoise'
import type { Arrival, SimulatedSpeaker, SimulationOverrides } from './types'
import type { MicPosition, Room, Speaker } from '../../rooms/types'

/** The direct sound's peak 1 m from a speaker: -6 dBFS. */
export const DIRECT_AT_1M = 0.5
/** A speaker with no position stands this far from the mic (m). */
const UNKNOWN_DISTANCE_M = 2.5
/** A room with no predicted RT60: a furnished hall's (s). */
const UNKNOWN_RT60_S = 0.45
/** The closest a speaker can be, so a speaker on the mic doesn't blow up 1/r (m). */
const NEAREST_M = 0.3

/**
 * The room a dry run synthesises for one speaker at one mic position: the
 * direct sound from their distance (with the card's latency and any extra
 * delay), the first reflections off the room's dimensions, its reverberation
 * and noise, the speaker's band (a sub 25-110 Hz, the rest from 55 Hz up),
 * each field the caller gave overriding it.
 */
export function simulationFor(
  room: Room,
  speaker: Speaker,
  mic: MicPosition,
  overrides: SimulationOverrides,
  roomRt60: number | null,
): { spec: SimulatedSpeaker; direct: Arrival; reflections: Arrival[] } {
  const sub = speaker.role === 'sub'
  const position = speaker.position
  const distanceM = Math.max(
    NEAREST_M,
    overrides.distanceM ??
      (position
        ? Math.hypot(
            position.x - mic.position.x,
            position.y - mic.position.y,
            position.z - mic.position.z,
          )
        : UNKNOWN_DISTANCE_M),
  )
  const latencyMs = overrides.latencyMs ?? 3
  const extraDelayMs = overrides.extraDelayMs ?? 0
  const offsetMs = latencyMs + extraDelayMs
  const gainDb = overrides.gainDb ?? 0
  const at1m = DIRECT_AT_1M * 10 ** (gainDb / 20)
  // The reflections need the speaker where the room says it is: an overridden distance has no direction.
  const reflections =
    (overrides.reflections ?? true) &&
    room.dimensions &&
    position &&
    overrides.distanceM === undefined
      ? firstReflections(room.dimensions, position, mic.position, at1m).map(
          (r) => ({ ...r, delayMs: r.delayMs + offsetMs }),
        )
      : []
  const spec: SimulatedSpeaker = {
    seed: overrides.seed ?? seedOf(`${speaker.id}/${mic.id}`),
    distanceM: Math.round(distanceM * 1000) / 1000,
    arrivalMs:
      Math.round(((distanceM / SPEED_OF_SOUND) * 1000 + offsetMs) * 1000) /
      1000,
    polarity: overrides.polarity ?? 1,
    gainDb,
    rt60: overrides.rt60 ?? roomRt60 ?? UNKNOWN_RT60_S,
    noiseDbfs: overrides.noiseDbfs ?? -75,
    latencyMs,
    extraDelayMs,
    highpassHz:
      overrides.highpassHz !== undefined ? overrides.highpassHz : sub ? 25 : 55,
    lowpassHz:
      overrides.lowpassHz !== undefined
        ? overrides.lowpassHz
        : sub
          ? 110
          : null,
    reflections: reflections.length,
  }
  return {
    spec,
    direct: { delayMs: spec.arrivalMs, gain: at1m / distanceM },
    reflections,
  }
}
