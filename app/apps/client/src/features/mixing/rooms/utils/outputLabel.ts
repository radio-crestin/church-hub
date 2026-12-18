import type { TFunction } from 'i18next'

import type { MixerOutputRef } from '../types'

/** "Bus 3 · Local out 9": the mix that feeds a speaker and the socket it leaves from. */
export function outputLabel(t: TFunction<'mixing'>, output: MixerOutputRef) {
  const mix = t(`rooms.outputs.kind.${output.kind}`, { n: output.number ?? '' })
  if (!output.physical) return mix
  const socket = t(`rooms.outputs.port.${output.physical.port}`, {
    n: output.physical.number,
  })
  return `${mix} · ${output.physical.label ?? socket}`
}
