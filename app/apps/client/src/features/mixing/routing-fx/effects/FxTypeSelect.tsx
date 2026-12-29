import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { fxTypeGroups, fxTypeName, NO_EFFECT } from './fxTypes'
import type { ParamWrite } from '../../components/detail/paramWrite'
import { paramTestId } from '../../components/detail/paramWrite'
import type { MixParamInfo } from '../../types'
import { mixTargetKey } from '../../utils/mixValueKey'

interface FxTypeSelectProps {
  info: MixParamInfo
  disabled?: boolean
  onWrite: ParamWrite
}

/** The effect a slot holds, by its name and grouped by family; loading another resets its settings to that effect's. */
export function FxTypeSelect({ info, disabled, onWrite }: FxTypeSelectProps) {
  const { t } = useTranslation('mixing')
  const id = useId()
  const codes = info.type.kind === 'enum' ? info.type.values : []
  const value = typeof info.value === 'string' ? info.value : ''
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="truncate text-xs text-fg-label">
        {t('routingFx.effects.type')}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled || info.readonly}
        onChange={(event) => onWrite(info, event.target.value)}
        data-testid={paramTestId(info, mixTargetKey(info.target))}
        className="h-8 w-full min-w-0 rounded-lg bg-field px-2 text-base text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus disabled:cursor-not-allowed disabled:text-fg-hint md:text-sm [@media(pointer:coarse)]:h-11"
      >
        {value === '' && <option value="">—</option>}
        {codes.includes(NO_EFFECT) && (
          <option value={NO_EFFECT}>{t('routingFx.effects.noEffect')}</option>
        )}
        {fxTypeGroups(codes.filter((code) => code !== NO_EFFECT)).map(
          ({ group, codes: own }) => (
            <optgroup
              key={group}
              label={t(`routingFx.effects.groups.${group}`)}
            >
              {own.map((code) => (
                <option key={code} value={code}>
                  {fxTypeName(code)}
                </option>
              ))}
            </optgroup>
          ),
        )}
      </select>
    </div>
  )
}
