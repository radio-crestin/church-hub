import { useTranslation } from 'react-i18next'

import type { ParamWrite } from './paramWrite'
import { paramTestId } from './paramWrite'
import type { MixParamInfo } from '../../types'
import { deviceParamLabel } from '../../utils/deviceParamLabel'
import { formatParamNumber } from '../../utils/formatParamNumber'
import { mixTargetKey } from '../../utils/mixValueKey'
import { paramDefault } from '../../utils/paramDefault'
import { paramInfoText } from '../../utils/paramInfoText'
import { paramUnit } from '../../utils/paramUnit'
import { scaleFor } from '../../utils/valueScale'
import { Knob } from '../controls/Knob'

interface ParamKnobProps {
  info: MixParamInfo
  disabled?: boolean
  onWrite: ParamWrite
  /** Its name here when the parameter's own isn't enough ("Mon Vox" for a send). */
  label?: string
  /** The EQ's band count, for a band frequency's reset value. */
  bandCount?: number
}

/** A console number as a knob: its range, unit and reset value from the console's own description of it. */
export function ParamKnob({
  info,
  disabled,
  onWrite,
  label,
  bandCount,
}: ParamKnobProps) {
  const { t } = useTranslation('mixing')
  const scale = scaleFor(info.type)
  const unit = info.unit ?? paramUnit(info.param)
  const defaultValue =
    info.defaultValue ?? paramDefault(info.param, scale, bandCount)
  const name = label ?? deviceParamLabel(info.param, t)
  return (
    <Knob
      value={typeof info.value === 'number' ? info.value : defaultValue}
      scale={scale}
      defaultValue={defaultValue}
      format={(value) => formatParamNumber(value, unit)}
      unit={unit}
      label={name}
      info={paramInfoText(info, name, t)}
      disabled={disabled || info.readonly}
      onChange={(value, end) => onWrite(info, value, end)}
      testId={paramTestId(info, mixTargetKey(info.target))}
    />
  )
}
