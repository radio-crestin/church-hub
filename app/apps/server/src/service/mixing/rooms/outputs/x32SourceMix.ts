import type { MixerOutputRef } from '../types'

/** The mix an X32 output source carries (0 off, 1-3 Main L/R/M-C, 4-19 Bus, 20-25 Matrix); null for any other. */
export function x32SourceMix(index: number): MixerOutputRef | null {
  if (index === 1) return { kind: 'main-l' }
  if (index === 2) return { kind: 'main-r' }
  if (index === 3) return { kind: 'main-c' }
  if (index >= 4 && index <= 19) return { kind: 'bus', number: index - 3 }
  if (index >= 20 && index <= 25) return { kind: 'matrix', number: index - 19 }
  return null
}
