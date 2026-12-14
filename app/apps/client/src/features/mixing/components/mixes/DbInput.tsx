import { useEffect, useState } from 'react'

import { MAX_DB, MIN_DB } from '../../constants'

interface DbInputProps {
  value: number
  label: string
  disabled: boolean
  onChange: (db: number) => void
}

/** A level typed in dB (-90 is off, +10 the top), kept as typed until it reads as a number. */
export function DbInput({ value, label, disabled, onChange }: DbInputProps) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])

  return (
    <label className="flex items-center gap-1.5 text-sm text-fg-hint">
      <input
        type="text"
        inputMode="decimal"
        disabled={disabled}
        aria-label={label}
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          const db = Number.parseFloat(event.target.value.replace(',', '.'))
          if (Number.isFinite(db)) {
            onChange(Math.min(MAX_DB, Math.max(MIN_DB, db)))
          }
        }}
        onBlur={() => setText(String(value))}
        className="h-8 w-20 rounded-lg bg-field px-2 text-right text-base tabular-nums text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus disabled:cursor-not-allowed md:text-sm"
      />
      dB
    </label>
  )
}
