import { round, SPEED_OF_SOUND, subtract, vectorLength } from './geometry'
import type { StageInput, StageMic, StageSource } from './types'

export interface DiPair {
  sourceId: string
  mic: string
  di: string
  delayDiMs?: number
  check: string
}

/** A close mic hears the amp later than the DI: delay the DI by the acoustic path, then compare polarity. */
export function diPair(
  source: StageSource,
  mic: StageMic,
  di: StageInput,
): DiPair {
  const ms =
    source.position && mic.position
      ? round(
          (vectorLength(subtract(mic.position, source.position)) /
            SPEED_OF_SOUND) *
            1000,
          2,
        )
      : undefined
  const delay =
    ms !== undefined
      ? `delay the DI (Ch ${di.channel}) by about ${ms} ms plus the amp's own latency`
      : 'delay the DI by the mic-to-speaker distance (2.9 ms per metre)'
  return {
    sourceId: source.id,
    mic: mic.id,
    di: `Ch ${di.channel}`,
    ...(ms !== undefined && { delayDiMs: ms }),
    check: `${delay}, then flip the DI's polarity and keep the setting with more low end; sweep the delay ±1 ms by ear for the fullest sound`,
  }
}
