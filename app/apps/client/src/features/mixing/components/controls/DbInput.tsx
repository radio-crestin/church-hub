import { type KeyboardEvent, useState } from 'react'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { MAX_DB, MIN_DB } from '../../constants'

interface DbInputProps {
  value: number
  label: string
  disabled: boolean
  /** Called once the level is typed: on Enter or when leaving the field. */
  onCommit: (db: number) => void
}

/** A level typed in dB (-90 is off, +10 the top); a typo puts the saved value back. */
export function DbInput({ value, label, disabled, onCommit }: DbInputProps) {
  const [text, setText] = useState(String(value))
  useEffectOnChange(() => setText(String(value)), [value])

  const commit = () => {
    const db = Number.parseFloat(text.replace(',', '.'))
    if (!Number.isFinite(db)) return setText(String(value))
    const next = Math.min(MAX_DB, Math.max(MIN_DB, Math.round(db * 10) / 10))
    setText(String(next))
    if (next !== value) onCommit(next)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') commit()
    if (event.key === 'Escape') setText(String(value))
  }

  return (
    <label className="flex items-center gap-1.5 text-sm text-fg-hint">
      <input
        type="text"
        inputMode="decimal"
        disabled={disabled}
        aria-label={label}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={onKeyDown}
        className="h-8 w-20 rounded-lg bg-field px-2 text-right text-base tabular-nums text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus disabled:cursor-not-allowed md:text-sm"
      />
      dB
    </label>
  )
}
