import type { MixerOutputRef } from '../types'

/** The mix a WING output carries a side of (MAIN 1-2 Main 1, BUS 5-6 Bus 3); null for a channel, an effect or another main. */
export function wingSourceMix(
  group: string,
  input: number,
): MixerOutputRef | null {
  if (group === 'MAIN' && input === 1) return { kind: 'main-l' }
  if (group === 'MAIN' && input === 2) return { kind: 'main-r' }
  const number = Math.ceil(input / 2)
  if (group === 'BUS') return { kind: 'bus', number }
  return group === 'MTX' ? { kind: 'matrix', number } : null
}
