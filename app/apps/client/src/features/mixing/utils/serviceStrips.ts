import type { MixState, MixStrip } from '../types'

/**
 * The channels a volunteer needs during a service: the ones the sound tech
 * named (every channel when none is). The main mix is always beside them.
 */
export function serviceStrips(mix: MixState): MixStrip[] {
  const named = mix.channels.filter((strip) => strip.name.trim() !== '')
  return named.length > 0 ? named : mix.channels
}
