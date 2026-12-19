import { useTranslation } from 'react-i18next'

interface UsbChoiceProps {
  /** What the person is asked: no USB send is free, or no pair for an FX return. */
  question: string
  options: { usb: number; label: string; carries: string; detail?: string }[]
  value: number | undefined
  onChange: (usb: number) => void
  testId: string
}

/** When nothing is free, the person picks which USB channel the slot may take, seeing what each carries now. */
export function UsbChoice({
  question,
  options,
  value,
  onChange,
  testId,
}: UsbChoiceProps) {
  const { t } = useTranslation('mixing')
  return (
    <fieldset className="space-y-2" data-testid={testId}>
      <legend className="mb-1 text-sm text-fg">{question}</legend>
      {options.map((option) => (
        <label
          key={option.usb}
          className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-line px-3 py-2 has-[:checked]:bg-selected sm:min-h-0"
        >
          <input
            type="radio"
            name={testId}
            checked={value === option.usb}
            onChange={() => onChange(option.usb)}
            className="mt-0.5 h-4 w-4 accent-primary"
            data-testid={`${testId}-${option.usb}`}
          />
          <span className="min-w-0 text-sm">
            <span className="block text-fg">{option.label}</span>
            <span className="block text-xs text-fg-hint">
              {t('hostFx.add.carries', { what: option.carries })}
              {option.detail ? ` · ${option.detail}` : ''}
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  )
}
