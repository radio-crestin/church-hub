import type { StripValues } from '../../question-ui/types'
import type { MixState, MixTarget } from '../../types'
import { allStrips } from '../../utils/allStrips'
import type { PictureValue } from '../types'

/** A strip's fader, pan and mute with the picture's values put in, before or after; null when the mix has no such strip. */
export function stripValuesAt(
  mix: MixState,
  target: MixTarget,
  values: PictureValue[],
  when: 'before' | 'after',
): StripValues | null {
  const strip = allStrips(mix).find((s) =>
    target.kind === 'main'
      ? s.kind === 'main'
      : 'number' in target &&
        s.kind === target.kind &&
        s.number === target.number,
  )
  if (!strip) return null
  const at = (param: string) => values.find((v) => v.param === param)?.[when]
  const level = at('level')
  const pan = at('mix/pan')
  const on = at('on')
  return {
    level: typeof level === 'number' ? level : strip.level,
    pan: typeof pan === 'number' ? pan : strip.pan,
    muted: typeof on === 'boolean' ? !on : !strip.on,
  }
}
