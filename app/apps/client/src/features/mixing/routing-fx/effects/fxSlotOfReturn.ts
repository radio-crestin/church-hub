import type { MixerFamily, StripTarget } from '../../types'

/** The effects slot an FX return brings back: X Air return N is slot N; an X32's returns come in pairs (1-2 is slot 1). */
export function fxSlotOfReturn(
  family: MixerFamily | undefined,
  strip: StripTarget,
): number | null {
  if (strip.kind !== 'fxreturn') return null
  return family === 'xair' ? strip.number : Math.ceil(strip.number / 2)
}
