import { useId, useState } from 'react'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'

interface NumberFieldProps {
  label: string
  unit: string
  value: number
  min: number
  max: number
  step?: number
  disabled?: boolean
  /** Called with a valid value when the field is left or Enter pressed; a value out of range goes back. */
  onCommit: (value: number) => void
  testId: string
}

/** A number typed in with its unit, kept to its range and sent once it is done (Enter or leaving the field). */
export function NumberField({
  label,
  unit,
  value,
  min,
  max,
  step = 1,
  disabled,
  onCommit,
  testId,
}: NumberFieldProps) {
  const id = useId()
  const [text, setText] = useState(String(value))
  useEffectOnChange(() => setText(String(value)), [value])
  const commit = () => {
    const next = Number(text.replace(',', '.'))
    if (!Number.isFinite(next) || next < min || next > max) {
      setText(String(value))
      return
    }
    if (next !== value) onCommit(next)
  }
  return (
    <label htmlFor={id} className="flex flex-col gap-1">
      <span className="text-xs font-medium text-fg-label">{label}</span>
      <span className="flex items-center gap-2">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          value={text}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          onChange={(event) => setText(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => event.key === 'Enter' && commit()}
          data-testid={testId}
          className="h-9 w-full rounded-[10px] bg-field px-3 text-sm tabular-nums text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus disabled:cursor-not-allowed disabled:text-fg-hint max-md:h-11 max-md:text-base"
        />
        <span className="w-8 shrink-0 text-xs text-fg-hint">{unit}</span>
      </span>
    </label>
  )
}
