import type { TFunction } from 'i18next'

import { localChangeText } from './localChangeText'
import { mixValueText } from './mixValueText'
import { paramLabel } from './paramLabel'
import { targetLabel } from './targetLabel'
import { WHOLE_PARAMS } from '../broadcast/utils/broadcastChangeText'
import type { MixChange, MixState } from '../types'

/**
 * What undoing a change writes back, as Undo and Redo name it: "Lead Vox · Fader, back to -10.0 dB"; a whole part of
 * a virtual mixer, or a mixer added or removed, only by its name: "Broadcast mix · Setup".
 */
export function writtenBackText(
  { change: { target, param }, before }: MixChange,
  mix: MixState | undefined,
  t: TFunction,
): string {
  const own = localChangeText(target, param, before, null, t)
  const what = `${targetLabel(target, mix, t)} · ${own?.param ?? paramLabel(param, t)}`
  if (own && (!own.before || WHOLE_PARAMS.has(param))) return what
  return t('mixing:bar.backTo', {
    what,
    value: own?.before ?? mixValueText(param, before, t),
  })
}
