import { useState } from 'react'

import { Input } from './Input'

interface TimeFieldProps {
  /** "HH:MM"; '' while what is typed is no time yet. */
  value: string
  onChange: (value: string) => void
  id?: string
  'aria-label'?: string
  testId?: string
  className?: string
}

/** Only its digits, with the colon where it goes: "930" → "9:30". */
function withColon(typed: string): string {
  const digits = typed.replace(/\D/g, '').slice(0, 4)
  return digits.length < 3
    ? digits
    : `${digits.slice(0, -2)}:${digits.slice(-2)}`
}

/** "9:30" or "9" as "09:30" and "09:00"; '' when it is no time of day. */
function toTime(text: string): string {
  const [hours = '', minutes = '00'] = text.split(':')
  if (!hours || Number(hours) > 23 || Number(minutes) > 59) return ''
  return `${hours.padStart(2, '0')}:${minutes}`
}

/**
 * A time of day in 24 hours, on every system: only its digits are typed (a
 * phone shows its number pad), the colon comes by itself.
 */
export function TimeField({
  value,
  onChange,
  testId,
  className = '',
  ...props
}: TimeFieldProps) {
  // What is being typed; null shows the value.
  const [typed, setTyped] = useState<string | null>(null)

  return (
    <Input
      {...props}
      data-testid={testId}
      inputMode="numeric"
      autoComplete="off"
      placeholder="10:00"
      value={typed ?? value}
      aria-invalid={typed !== null && !toTime(typed)}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => {
        const text = withColon(event.currentTarget.value)
        setTyped(text)
        onChange(toTime(text))
      }}
      onBlur={() => {
        if (value) setTyped(null)
      }}
      className={`tabular-nums ${className}`}
    />
  )
}
