import { mixValueKey } from './mixValueKey'
import type { LayerEditor } from '../hooks/useLayerEditor'
import type { MixParam, MixParamValue } from '../types'

/** Where a shown value comes from: the layer being edited, the default mix under it, or the mixer as it is now (saved nowhere). */
export type ValueSource = 'layer' | 'default' | 'console'

export interface ResolvedValue {
  value: MixParamValue
  source: ValueSource
  /** What reverting gives back: the default mix's value, when it sets one. */
  inherited: MixParamValue | undefined
}

/** A parameter's value as the edited layer has it: its own, else the default mix's, else the mixer's. */
export function resolveValue(
  editor: Pick<LayerEditor, 'own' | 'inherited'>,
  param: MixParam,
  consoleValue: MixParamValue,
): ResolvedValue {
  const key = mixValueKey(param)
  const own = editor.own.get(key)
  const inherited = editor.inherited.get(key)?.value
  if (own) return { value: own.value, source: 'layer', inherited }
  if (inherited !== undefined) {
    return { value: inherited, source: 'default', inherited }
  }
  return { value: consoleValue, source: 'console', inherited }
}
