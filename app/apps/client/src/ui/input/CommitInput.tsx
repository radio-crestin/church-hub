import { useState } from 'react'

import { Input } from './Input'

interface CommitInputProps {
  id?: string
  value: string
  maxLength?: number
  disabled?: boolean
  /** Called with a new, not empty text when the field is left or Enter pressed; an empty one goes back. */
  onCommit: (value: string) => void
  testId: string
}

/** A text sent once it is done (Enter or leaving the field); Escape puts it back. */
export function CommitInput({
  id,
  value,
  maxLength,
  disabled,
  onCommit,
  testId,
}: CommitInputProps) {
  const [text, setText] = useState(value)
  // While drawing, not in an effect: a kept page runs its effects again when it comes back, over what was just typed.
  const [saved, setSaved] = useState(value)
  if (saved !== value) {
    setSaved(value)
    setText(value)
  }
  const commit = () => {
    const next = text.trim()
    if (!next || next === value) return setText(value)
    onCommit(next)
  }
  return (
    <Input
      id={id}
      value={text}
      maxLength={maxLength}
      disabled={disabled}
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
        if (event.key !== 'Escape' || text === value) return
        event.stopPropagation()
        setText(value)
      }}
      data-testid={testId}
      className="touch:h-11"
    />
  )
}
