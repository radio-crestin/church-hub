import type { MixState, MixStrip } from '../types'

/** Every strip in console order, the main mix last: the order ← → move the selection along. */
export function allStrips(mix: MixState): MixStrip[] {
  return [
    ...mix.channels,
    ...mix.returns,
    ...mix.buses,
    ...mix.fxSends,
    ...mix.matrices,
    ...mix.extraMains,
    ...mix.dcas,
    mix.main,
  ]
}
