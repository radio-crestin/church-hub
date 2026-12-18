import type { MixerOutputRef } from '../types'

/** The mix an X Air aux out carries (26-31 Bus 1-6, 36-37 Main L/R); null for a channel, FX or USB source. */
export function xairSourceMix(index: number): MixerOutputRef | null {
  if (index >= 26 && index <= 31) return { kind: 'bus', number: index - 25 }
  if (index === 36) return { kind: 'main-l' }
  if (index === 37) return { kind: 'main-r' }
  return null
}
