import { type KeyboardEvent, useId, useRef, useState } from 'react'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { Input } from '~/ui/input'
import { Label } from '~/ui/label'

interface CommitFieldProps {
  label: string
  value: string
  /** Turns the typed text into the value to save, or null to put the saved one back. */
  parse?: (text: string) => string | null
  onCommit: (text: string) => void
  disabled: boolean
  inputMode?: 'text' | 'decimal'
  /** A unit after the field ("m", "°"). */
  suffix?: string
  testId: string
}

/**
 * A field saved once it is typed: on Enter or when leaving it. Escape or a
 * value that doesn't parse puts the saved one back.
 */
export function CommitField({
  label,
  value,
  parse = (text) => text.trim(),
  onCommit,
  disabled,
  inputMode = 'text',
  suffix,
  testId,
}: CommitFieldProps) {
  const id = useId()
  const [text, setText] = useState(value)
  // What was last sent: Enter then leaving the field saves it once.
  const sent = useRef(value)
  useEffectOnChange(() => {
    setText(value)
    sent.current = value
  }, [value])

  const commit = () => {
    const next = parse(text)
    if (next === null) return setText(value)
    setText(next)
    if (next === sent.current) return
    sent.current = next
    onCommit(next)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') commit()
    if (event.key === 'Escape') setText(value)
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-1.5">
        <Input
          id={id}
          value={text}
          inputMode={inputMode}
          disabled={disabled}
          data-testid={testId}
          onChange={(event) => setText(event.target.value)}
          onBlur={commit}
          onKeyDown={onKeyDown}
          className={`max-md:h-11 ${inputMode === 'decimal' ? 'tabular-nums' : ''}`}
        />
        {suffix && <span className="text-xs text-fg-hint">{suffix}</span>}
      </div>
    </div>
  )
}
