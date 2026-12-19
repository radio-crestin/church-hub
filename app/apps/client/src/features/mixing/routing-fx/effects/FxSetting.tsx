import { FxChoice } from './FxChoice'
import { fxParamName } from './fxParamName'
import { ParamKnob } from '../../components/detail/ParamKnob'
import type { ParamWrite } from '../../components/detail/paramWrite'
import type { MixParamInfo } from '../../types'

/** One effect setting: a knob for a number, a list or a toggle for a choice. */
export function FxSetting({
  info,
  disabled,
  onWrite,
}: {
  info: MixParamInfo
  disabled?: boolean
  onWrite: ParamWrite
}) {
  if (info.type.kind === 'enum') {
    return <FxChoice info={info} disabled={disabled} onWrite={onWrite} />
  }
  return (
    <ParamKnob
      info={info}
      disabled={disabled}
      onWrite={onWrite}
      label={fxParamName(info.description)}
    />
  )
}
