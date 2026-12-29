import { useTranslation } from 'react-i18next'

import { FxChoice } from './FxChoice'
import { FxToggle } from './FxToggle'
import { fxParamName } from './fxParamName'
import { ParamKnob } from '../../components/detail/ParamKnob'
import type { ParamWrite } from '../../components/detail/paramWrite'
import { paramTestId } from '../../components/detail/paramWrite'
import type { MixParamInfo } from '../../types'
import { mixTargetKey } from '../../utils/mixValueKey'

/** A number with two positions, 0 and 1 (a combinator band's lock): a switch, not a knob. */
const isTwoWay = (info: MixParamInfo) =>
  info.type.kind === 'linf' &&
  info.type.min === 0 &&
  info.type.max === 1 &&
  info.type.step === 1

/** One effect setting: a knob for a number, a toggle for an on/off one, a list or a toggle for a choice. */
export function FxSetting({
  info,
  disabled,
  onWrite,
}: {
  info: MixParamInfo
  disabled?: boolean
  onWrite: ParamWrite
}) {
  const { t } = useTranslation('mixing')
  if (info.type.kind === 'enum') {
    return <FxChoice info={info} disabled={disabled} onWrite={onWrite} />
  }
  if (isTwoWay(info)) {
    const isOn = info.value === 1
    return (
      <FxToggle
        name={fxParamName(info.description)}
        isOn={isOn}
        disabled={disabled || info.readonly}
        onToggle={() => onWrite(info, isOn ? 0 : 1)}
        testId={paramTestId(info, mixTargetKey(info.target))}
      />
    )
  }
  return (
    <ParamKnob
      info={info}
      disabled={disabled}
      onWrite={onWrite}
      // How much of the effect is mixed in is the slot's own setting, not the effect's.
      label={
        info.param === 'mix' ? t('param.fxMix') : fxParamName(info.description)
      }
    />
  )
}
