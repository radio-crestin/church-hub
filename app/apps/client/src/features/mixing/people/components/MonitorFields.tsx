import { useTranslation } from 'react-i18next'

import { Input } from '~/ui/input'
import { NativeSelect } from '~/ui/select'
import { StageField } from '../../stage/components/StageField'
import { MONITOR_KINDS, type MonitorPreferences } from '../types'
import { enumOptions } from '../utils/enumOptions'

interface MonitorFieldsProps {
  value: MonitorPreferences
  onChange: (patch: Partial<MonitorPreferences>) => void
  disabled: boolean
}

/** What a performer hears on stage: a wedge or in-ears, its bus and what they want in it. */
export function MonitorFields({
  value,
  onChange,
  disabled,
}: MonitorFieldsProps) {
  const { t } = useTranslation('mixing')
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="pb-2 text-sm font-medium text-fg">
        {t('people.monitor.title')}
      </legend>
      <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
        <StageField id="people-monitor-kind" label={t('people.monitor.kind')}>
          <NativeSelect
            id="people-monitor-kind"
            testId="mixing-people-monitor-kind"
            value={value.kind ?? ''}
            disabled={disabled}
            options={enumOptions(
              MONITOR_KINDS,
              (v) => t(`people.monitors.${v}`),
              t('people.notSet'),
            )}
            onChange={(kind) => onChange({ kind: kind || undefined })}
          />
        </StageField>
        <StageField id="people-monitor-bus" label={t('people.monitor.bus')}>
          <Input
            id="people-monitor-bus"
            type="number"
            inputMode="numeric"
            min={1}
            max={16}
            value={value.bus ?? ''}
            disabled={disabled || value.kind === 'none'}
            onChange={(e) =>
              onChange({
                bus: e.target.value === '' ? undefined : Number(e.target.value),
              })
            }
            className="tabular-nums max-md:h-11"
          />
        </StageField>
      </div>
      <StageField id="people-monitor-wants" label={t('people.monitor.wants')}>
        <Input
          id="people-monitor-wants"
          value={value.wants ?? ''}
          placeholder={t('people.monitor.wantsPlaceholder')}
          disabled={disabled}
          onChange={(e) => onChange({ wants: e.target.value })}
          className="max-md:h-11"
        />
      </StageField>
    </fieldset>
  )
}
