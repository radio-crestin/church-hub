import type { MixerOutputRef } from '../types'

/**
 * X Air main outs: one source for the XLR pair (`/routing/main/01`: 0 LR,
 * 1 MON, 2-10 a USB pair); out 1 is its left side, out 2 its right.
 */
export function xairMainOutMix(
  index: number,
  socket: number,
): MixerOutputRef | null {
  if (index !== 0) return null
  return { kind: socket === 1 ? 'main-l' : 'main-r' }
}
