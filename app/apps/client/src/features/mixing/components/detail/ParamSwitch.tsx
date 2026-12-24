import { useTranslation } from 'react-i18next'

import type { ParamWrite } from './paramWrite'
import { paramTestId } from './paramWrite'
import { useInfo } from '../../hooks/useInfoLine'
import type { MixParamInfo } from '../../types'
import { deviceParamLabel } from '../../utils/deviceParamLabel'
import { mixTargetKey } from '../../utils/mixValueKey'
import { paramInfoText } from '../../utils/paramInfoText'

interface ParamSwitchProps {
  info: MixParamInfo
  disabled?: boolean
  onWrite: ParamWrite
  /** A short name on the button ("48V", "Ø"); the parameter's own name when omitted. */
  text?: string
}

/** An on/off parameter (phantom power, phase invert, low cut) as a toggle button: grey fill when on. */
export function ParamSwitch({
  info,
  disabled,
  onWrite,
  text,
}: ParamSwitchProps) {
  const { t } = useTranslation('mixing')
  const name = deviceParamLabel(info.param, t)
  const isOn = info.value === true
  const infoProps = useInfo(
    t('detail.switchInfo', {
      info: paramInfoText(info, name, t),
      state: isOn ? t('detail.on') : t('detail.off'),
    }),
  )
  return (
    <button
      type="button"
      aria-pressed={isOn}
      aria-label={name}
      data-tooltip={name}
      disabled={disabled || info.readonly}
      onClick={() => onWrite(info, !isOn)}
      data-testid={paramTestId(info, mixTargetKey(info.target))}
      {...infoProps}
      className={`h-8 min-w-11 rounded-lg px-2 text-xs font-medium tabular-nums transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:h-11 ${
        isOn
          ? 'bg-selected text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)]'
          : 'bg-field text-fg-hint hover:bg-hover hover:text-fg-label'
      }`}
    >
      {text ?? name}
    </button>
  )
}
