import { useTranslation } from 'react-i18next'

import { ParamBits } from './ParamBits'
import { ParamKnob } from './ParamKnob'
import { ParamSelect } from './ParamSelect'
import { ParamSwitch } from './ParamSwitch'
import { ParamText } from './ParamText'
import type { ParamWrite } from './paramWrite'
import type { MixParamInfo } from '../../types'
import { deviceParamLabel } from '../../utils/deviceParamLabel'

interface ParamControlProps {
  info: MixParamInfo
  disabled?: boolean
  onWrite: ParamWrite
  label?: string
}

const isSwitch = (info: MixParamInfo) =>
  info.type.kind === 'enum' &&
  info.type.values.length === 2 &&
  info.type.values.includes('OFF') &&
  info.type.values.includes('ON')

/** Any console parameter, with the control its type calls for: a switch, a list, a knob, a name typed in, or a chip per member. */
export function ParamControl({
  info,
  disabled,
  onWrite,
  label,
}: ParamControlProps) {
  const { t } = useTranslation('mixing')
  if (isSwitch(info)) {
    return (
      <div className="flex w-28 flex-col gap-1">
        <span className="line-clamp-2 text-xs text-fg-label">
          {label ?? deviceParamLabel(info.param, t)}
        </span>
        <ParamSwitch
          info={info}
          disabled={disabled}
          onWrite={onWrite}
          text={info.value === true ? t('detail.on') : t('detail.off')}
        />
      </div>
    )
  }
  switch (info.type.kind) {
    case 'enum':
      return (
        <div className="w-28">
          <ParamSelect
            info={info}
            disabled={disabled}
            onWrite={onWrite}
            label={label}
          />
        </div>
      )
    case 'string':
      return (
        <div className="w-28">
          <ParamText
            info={info}
            disabled={disabled}
            onWrite={onWrite}
            label={label}
          />
        </div>
      )
    case 'bitmap':
      return (
        <ParamBits
          info={info}
          disabled={disabled}
          onWrite={onWrite}
          label={label}
        />
      )
    default:
      return (
        <ParamKnob
          info={info}
          disabled={disabled}
          onWrite={onWrite}
          label={label}
        />
      )
  }
}
