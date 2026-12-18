import type { MixerOutputRef } from '../rooms/types'

/** The mix a speaker is fed by, as one key: speakers with the same key share one test signal, EQ and level. */
export const outputKey = (output: MixerOutputRef) =>
  `${output.deviceId ?? ''}:${output.kind}:${output.number ?? 0}`
