import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import type { ParamWrite } from './paramWrite'
import { paramTestId } from './paramWrite'
import type { MixParamInfo } from '../../types'
import { choiceLabel } from '../../utils/choiceLabel'
import { deviceParamLabel } from '../../utils/deviceParamLabel'
import { mixTargetKey } from '../../utils/mixValueKey'
import { paramInfoText } from '../../utils/paramInfoText'
import { isModelChoice } from '../../utils/wingModelNames'

interface ParamSelectProps {
  info: MixParamInfo
  disabled?: boolean
  onWrite: ParamWrite
  label?: string
  /** A choice in words, where its parameter alone doesn't say (a source's number). */
  choiceName?: (value: string) => string
}

/** One of a parameter's choices (gate mode, ratio, band type), as a compact list. */
export function ParamSelect({
  info,
  disabled,
  onWrite,
  label,
  choiceName,
}: ParamSelectProps) {
  const { t } = useTranslation('mixing')
  const id = useId()
  const values = info.type.kind === 'enum' ? info.type.values : []
  // The model a WING's block holds, beside that model's own controls, one of which may be its "Mode".
  const isModel = isModelChoice(info.param, values)
  const name =
    label ?? (isModel ? t('detail.model') : deviceParamLabel(info.param, t))
  const value = typeof info.value === 'string' ? info.value : ''
  const nameOf =
    choiceName ?? ((choice: string) => choiceLabel(info.param, choice, t))
  const tooltip = t('controls.info', {
    info: isModel ? t('detail.info.model') : paramInfoText(info, name, t),
    value: value ? nameOf(value) : '',
    hint: t('detail.chooseHint'),
  })
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="truncate text-xs text-fg-label">
        {name}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled || info.readonly}
        onChange={(event) => onWrite(info, event.target.value)}
        data-testid={paramTestId(info, mixTargetKey(info.target))}
        data-tooltip={tooltip}
        className="h-8 w-full min-w-0 rounded-lg bg-field px-2 text-base text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus disabled:cursor-not-allowed disabled:text-fg-hint md:text-sm [@media(pointer:coarse)]:h-11"
      >
        {value === '' && <option value="">—</option>}
        {values.map((choice) => (
          <option key={choice} value={choice}>
            {nameOf(choice)}
          </option>
        ))}
      </select>
    </div>
  )
}
