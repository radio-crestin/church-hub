import type { TFunction } from 'i18next'

import { mixValueText } from './mixValueText'
import { paramLabel } from './paramLabel'
import { targetLabel } from './targetLabel'
import {
  broadcastChangeText,
  WHOLE_PARAMS,
} from '../broadcast/utils/broadcastChangeText'
import type { MixChange, MixState } from '../types'

/**
 * What undoing a change writes back, as Undo and Redo name it: "Lead Vox · Fader, back to -10.0 dB"; a whole part of
 * the broadcast mix only by its name: "Broadcast mix · Setup".
 */
export function writtenBackText(
  { change: { target, param }, before }: MixChange,
  mix: MixState | undefined,
  t: TFunction,
): string {
  const broadcast =
    target.kind === 'broadcast'
      ? broadcastChangeText(param, before, null, t)
      : null
  const what = `${targetLabel(target, mix, t)} · ${broadcast?.param ?? paramLabel(param, t)}`
  if (broadcast && WHOLE_PARAMS.has(param)) return what
  return t('mixing:bar.backTo', {
    what,
    value: broadcast?.before ?? mixValueText(param, before, t),
  })
}
