import type { ConsoleKind, StripTarget } from '../../types'

/** The effects slot an FX return brings back: X Air return N is slot N; an X32's returns come in pairs (1-2 is slot 1). */
export function fxSlotOfReturn(
  kind: ConsoleKind | undefined,
  strip: StripTarget,
): number | null {
  if (strip.kind !== 'fxreturn') return null
  return kind === 'xair' ? strip.number : Math.ceil(strip.number / 2)
}
