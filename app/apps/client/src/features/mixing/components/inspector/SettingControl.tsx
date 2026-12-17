import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '~/ui/input'
import { Select } from '~/ui/select'
import { Slider } from '~/ui/slider'
import { Switch } from '~/ui/switch/Switch'
import { BitmapChoice } from './BitmapChoice'
import { OnOffChoice } from './OnOffChoice'
import type { ConsoleSetting, MixParamValue } from '../../types'
import { fromLogPosition, LOG_STEPS, toLogPosition } from '../../utils/logScale'
import { settingValueText } from '../../utils/settingValueText'

interface SettingControlProps {
  setting: ConsoleSetting
  value: MixParamValue
  label: string
  disabled: boolean
  testId: string
  onChange: (value: MixParamValue) => void
}

const isOnOff = (values: string[]) =>
  values.length === 2 && values.includes('ON') && values.includes('OFF')

/** A text setting (a name), saved when the field is left or Enter is pressed. */
function TextSetting({
  value,
  label,
  disabled,
  testId,
  onChange,
}: Omit<SettingControlProps, 'setting'>) {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => setDraft(String(value)), [value])
  const commit = () => draft !== String(value) && onChange(draft)
  return (
    <Input
      aria-label={label}
      value={draft}
      maxLength={12}
      disabled={disabled}
      data-testid={testId}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => event.key === 'Enter' && commit()}
    />
  )
}

/** The control a setting's type calls for: a switch, a choice, a slider, numbered buttons or a text field. */
export function SettingControl(props: SettingControlProps) {
  const { setting, value, label, disabled, testId, onChange } = props
  const { t } = useTranslation('mixing')
  const { type, unit } = setting
  const text = (next: number) => settingValueText(setting, next, t, type, unit)

  if (typeof value === 'boolean') {
    return (
      <OnOffChoice
        on={value}
        label={label}
        disabled={disabled}
        onChange={onChange}
      />
    )
  }
  switch (type.kind) {
    case 'string':
      return <TextSetting {...props} />
    case 'enum':
      return isOnOff(type.values) ? (
        <Switch
          checked={value === 'ON'}
          disabled={disabled}
          aria-labelledby={`${testId}-label`}
          data-testid={testId}
          onCheckedChange={(checked) => onChange(checked ? 'ON' : 'OFF')}
        />
      ) : (
        <div className="w-40">
          <Select
            testId={testId}
            aria-labelledby={`${testId}-label`}
            value={String(value)}
            disabled={disabled}
            options={type.values.map((choice) => ({
              value: choice,
              label: choice,
            }))}
            onChange={onChange}
          />
        </div>
      )
    case 'bitmap':
      return (
        <BitmapChoice
          value={Number(value)}
          bits={type.bits}
          label={label}
          bitLabel={(bit) => `${label} ${bit}`}
          disabled={disabled}
          onChange={onChange}
        />
      )
    case 'logf':
      return (
        <Slider
          className="w-full"
          label={label}
          testId={testId}
          disabled={disabled}
          min={0}
          max={LOG_STEPS}
          value={[toLogPosition(Number(value), type.min, type.max)]}
          showValue={false}
          ariaValueText={text(Number(value))}
          onValueChange={([position]) =>
            onChange(fromLogPosition(position ?? 0, type.min, type.max))
          }
        />
      )
    default: {
      const [min, max, step] =
        type.kind === 'level'
          ? [type.minDb, type.maxDb, 0.5]
          : type.kind === 'linf'
            ? [type.min, type.max, type.step]
            : [type.min, type.max, 1]
      return (
        <Slider
          className="w-full"
          label={label}
          testId={testId}
          disabled={disabled}
          min={min}
          max={max}
          step={step}
          value={[Number(value)]}
          showValue={false}
          ariaValueText={text(Number(value))}
          onValueChange={([next]) => onChange(next ?? min)}
        />
      )
    }
  }
}
