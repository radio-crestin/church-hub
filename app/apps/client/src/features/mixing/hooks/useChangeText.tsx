import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useFxParamInfo } from './useFxParamInfo'
import { broadcastChangeText } from '../broadcast/utils/broadcastChangeText'
import { ParamName } from '../components/changes/ParamName'
import { useHostFxChangeText } from '../hostfx/hooks/useHostFxChangeText'
import type { MixChange, MixState } from '../types'
import { beforeAfterText } from '../utils/beforeAfterText'
import { consoleValueText } from '../utils/consoleValueText'
import { formatParamNumber } from '../utils/formatParamNumber'
import { mixValueText } from '../utils/mixValueText'
import { skipText } from '../utils/skipText'
import { targetLabel } from '../utils/targetLabel'

interface ChangeText {
  /** The strip or effect it set: "Kick". */
  name: string
  /** What of it: "Fader". */
  param: ReactNode
  /** "−3.0 → −5.0 dB". */
  values: string
  /** What else to say of it: the settings it reset, why it wasn't made, that it was undone. */
  notes: string[]
}

/** One change in words. `resets`: how many settings its new effect reset. */
export function useChangeText(
  change: MixChange,
  resets: number,
  mix: MixState | undefined,
): ChangeText {
  const { t } = useTranslation('mixing')
  const { target, param } = change.change
  const asked = change.status === 'skipped' ? change.change.value : change.after
  // Host FX and the broadcast mix on the virtual mixer: named by their own parameters.
  const hostFx =
    useHostFxChangeText(change, asked) ??
    (target.kind === 'broadcast'
      ? broadcastChangeText(param, change.before, asked, t)
      : null)
  // A console effect's setting is named and measured by the effect in its slot.
  const fx = useFxParamInfo(target, param)
  const valueText = (value: MixChange['after']) =>
    fx && typeof value === 'number' && fx.type.kind !== 'enum'
      ? formatParamNumber(value, fx.unit)
      : (consoleValueText(param, value, mix, t) ??
        mixValueText(param, value, t))
  return {
    name: targetLabel(target, mix, t),
    param: hostFx?.param ?? <ParamName target={target} param={param} />,
    values: beforeAfterText(
      hostFx?.before ?? valueText(change.before),
      hostFx?.after ?? valueText(asked),
    ),
    notes: [
      resets > 0 && t('changes.settingsReset', { count: resets }),
      change.skipReason && skipText(change, t),
      change.undoneBy !== null && t('changes.undoneTag'),
    ].filter((note): note is string => Boolean(note)),
  }
}
