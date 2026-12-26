import { TEXT_EFFECTS } from './textEffects'
import type { AnimationType, TextEffectType } from '../../../types'

/** Whether an animation brings a text in piece by piece. */
export function isTextEffect(
  type: AnimationType | undefined,
): type is TextEffectType {
  return type !== undefined && type in TEXT_EFFECTS
}
