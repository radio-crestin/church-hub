import type { TFunction } from 'i18next'

import { changedValueText } from './changedValueText'
import { localChangeText } from './localChangeText'
import { namedParamLabel } from './namedParamLabel'
import { targetLabel } from './targetLabel'
import type { MixChange, MixState } from '../types'

/**
 * What undoing a change writes back, as Undo and Redo name it: "Lead Vox · Fader, back to -10.0 dB"; a whole part of
 * a virtual mixer, or a mixer added or removed, only by its name: "Virtual mixer · Setup".
 */
export function writtenBackText(
  { change: { target, param }, before, after, setting }: MixChange,
  mix: MixState | undefined,
  t: TFunction,
): string {
  const own = localChangeText(target, param, before, null, t)
  const what = `${targetLabel(target, mix, t)} · ${own?.param ?? namedParamLabel({ param, setting, values: [before, after] }, t)}`
  if (own && !own.before) return what
  return t('mixing:bar.backTo', {
    what,
    value: own?.before ?? changedValueText({ param, setting }, before, mix, t),
  })
}
