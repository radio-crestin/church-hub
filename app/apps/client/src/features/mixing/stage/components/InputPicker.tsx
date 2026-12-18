import { useTranslation } from 'react-i18next'

import { NativeSelect } from '~/ui/select'
import type { LiveInput } from '../types'

interface InputPickerProps {
  id: string
  /** The channel picked, or null for none. */
  value: number | null
  inputs: LiveInput[]
  onChange: (channel: number | null) => void
  disabled?: boolean
  testId?: string
}

/**
 * Picks the console channel a mic or a DI is plugged into: each one as the
 * console has it ("Ch 3 'Gtr' ← In 3 · 32 dB · 48V") and what the stage
 * already has on it.
 */
export function InputPicker({
  id,
  value,
  inputs,
  onChange,
  disabled,
  testId,
}: InputPickerProps) {
  const { t } = useTranslation('mixing')
  const label = (input: LiveInput) =>
    [
      input.label,
      input.gainDb !== undefined &&
        t('stage.picker.gain', { db: Math.round(input.gainDb) }),
      input.phantom && t('stage.phantom'),
      input.linked?.length && `· ${input.linked.join(', ')}`,
    ]
      .filter(Boolean)
      .join(' ')
  const options = [
    { value: '', label: t('stage.picker.none') },
    ...inputs.map((input) => ({
      value: String(input.channel),
      label: label(input),
    })),
  ]
  return (
    <NativeSelect
      id={id}
      testId={testId}
      value={value === null ? '' : String(value)}
      options={options}
      disabled={disabled}
      onChange={(next) => onChange(next === '' ? null : Number(next))}
    />
  )
}
