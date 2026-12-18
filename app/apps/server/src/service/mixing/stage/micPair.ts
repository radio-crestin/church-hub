import {
  aimVector,
  offAxisDeg,
  round,
  SPEED_OF_SOUND,
  subtract,
  vectorLength,
} from './geometry'
import type { StageMic, StageSource } from './types'

export interface MicPair {
  sourceId: string
  a: string
  b: string
  /** How much later b hears the source than a (ms); negative = earlier. */
  arrivalDifferenceMs?: number
  /** Angle between the two mics' axes; near 180 = facing each other (snare top/bottom, kick in/out). */
  facingDeg?: number
  check: string
}

/** Two mics on one source: time and polarity between them. `flip` is the one to try flipping. */
export function micPair(
  source: StageSource,
  a: StageMic,
  b: StageMic,
  flip: StageMic = b,
): MicPair {
  const at = source.position
  const diff =
    at && a.position && b.position
      ? round(
          ((vectorLength(subtract(b.position, at)) -
            vectorLength(subtract(a.position, at))) /
            SPEED_OF_SOUND) *
            1000,
          2,
        )
      : undefined
  const facing =
    a.aimDeg !== undefined && b.aimDeg !== undefined
      ? round(
          offAxisDeg(
            { x: 0, y: 0, z: 0 },
            aimVector(a.aimDeg, a.tiltDeg),
            aimVector(b.aimDeg, b.tiltDeg),
          ),
          0,
        )
      : undefined
  const polarity =
    facing !== undefined && facing > 120
      ? `${a.name} and ${b.name} face each other: flip the polarity of one (usually ${flip.name}) and keep the setting with more low end`
      : `play both: flip the polarity of ${flip.name} and keep the setting with more low end`
  const time =
    diff === undefined
      ? 'place the source and both mics to get the arrival difference'
      : Math.abs(diff) >= 0.1
        ? `delay ${diff > 0 ? a.name : b.name} by about ${Math.abs(diff)} ms to line it up with ${diff > 0 ? b.name : a.name}, then fine-tune by ear in 0.1 ms steps`
        : 'arrivals already line up within 0.1 ms'
  return {
    sourceId: source.id,
    a: a.id,
    b: b.id,
    ...(diff !== undefined && { arrivalDifferenceMs: diff }),
    ...(facing !== undefined && { facingDeg: facing }),
    check: `${polarity}; ${time}`,
  }
}
