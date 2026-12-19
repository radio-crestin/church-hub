import type { LayerValue, MixState } from '../types'

/** Every named channel's mute as the mixer has it now (every channel when none is named). */
export function consoleMutes(mix: MixState): LayerValue[] {
  const named = mix.channels.filter((strip) => strip.name.trim())
  return (named.length > 0 ? named : mix.channels).map((strip) => ({
    target: { kind: 'channel', number: strip.number },
    param: 'on',
    value: strip.on,
  }))
}
