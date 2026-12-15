import { RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { OverrideDot } from './OverrideDot'
import { SettingControl } from './SettingControl'
import type { ConsoleSetting, MixParamValue, MixValue } from '../../types'
import type { ResolvedValue } from '../../utils/resolveValue'
import { consoleSettingLabel } from '../../utils/settingLabel'
import { settingValueText } from '../../utils/settingValueText'

interface SettingRowProps {
  setting: ConsoleSetting
  resolved: ResolvedValue
  /** The edited layer is a scene's or a song's: its own values are changes. */
  marksChanges: boolean
  layerName: string
  disabled: boolean
  /** Why it is set differently: at once and confirmed, or only with setup rights. */
  hint?: string
  onChange: (value: MixValue) => void
  onRevert: () => void
}

const isWide = (setting: ConsoleSetting) =>
  ['level', 'linf', 'logf', 'bitmap'].includes(setting.type.kind) &&
  typeof setting.value !== 'boolean'

/**
 * One setting: its name and value, its control, and, when the edited scene
 * changes it, a dot, "Default: …" and Revert. A value saved
 * nowhere shows the mixer's, quieter.
 */
export function SettingRow({
  setting,
  resolved,
  marksChanges,
  layerName,
  disabled,
  hint,
  onChange,
  onRevert,
}: SettingRowProps) {
  const { t } = useTranslation('mixing')
  const label = consoleSettingLabel(setting, t)
  const testId = `mixing-setting-${setting.address.slice(1).replaceAll('/', '-')}`
  const showsChange = resolved.source === 'layer' && marksChanges
  const text = (value: MixParamValue) =>
    settingValueText(setting, value, t, setting.type, setting.unit)
  const write = (value: MixParamValue) =>
    onChange({
      target: setting.target,
      param: setting.param,
      value,
    } as MixValue)

  return (
    <li
      data-testid={testId}
      data-source={resolved.source}
      className={`flex gap-x-3 gap-y-1.5 py-2 ${isWide(setting) ? 'flex-col' : 'items-center'}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="flex min-w-0 flex-col">
          <span
            id={`${testId}-control-label`}
            className="truncate text-sm text-fg"
          >
            {label}
          </span>
          {hint && <span className="text-xs text-fg-hint">{hint}</span>}
          {showsChange && resolved.inherited !== undefined && (
            <span
              data-testid={`${testId}-default`}
              className="text-xs tabular-nums text-fg-hint"
            >
              {t('scenes.defaultIs', { value: text(resolved.inherited) })}
            </span>
          )}
        </span>
        {showsChange && (
          <OverrideDot
            label={t('scenes.changedIn', { name: layerName })}
            testId={`${testId}-changed`}
          />
        )}
        {isWide(setting) && (
          <span
            data-testid={`${testId}-value`}
            title={
              resolved.source === 'console' ? t('scenes.fromMixer') : undefined
            }
            className={`ml-auto shrink-0 text-xs tabular-nums ${resolved.source === 'console' ? 'text-fg-hint' : 'text-fg-label'}`}
          >
            {text(resolved.value)}
          </span>
        )}
      </div>
      <div
        className={`flex items-center gap-2 ${isWide(setting) ? 'w-full' : 'shrink-0'}`}
      >
        <div className={isWide(setting) ? 'min-w-0 flex-1' : ''}>
          <SettingControl
            setting={setting}
            value={resolved.value}
            label={label}
            disabled={disabled}
            testId={`${testId}-control`}
            onChange={write}
          />
        </div>
        {showsChange && !disabled && (
          <button
            type="button"
            onClick={onRevert}
            aria-label={t('scenes.revertSetting', { name: label })}
            data-testid={`${testId}-revert`}
            className="flex h-8 shrink-0 items-center gap-1 rounded-md px-2 text-xs text-fg-label transition-colors pointer-coarse:h-11 hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
          >
            <RotateCcw strokeWidth={2} className="h-3 w-3" />
            {t('scenes.revert')}
          </button>
        )}
      </div>
    </li>
  )
}
