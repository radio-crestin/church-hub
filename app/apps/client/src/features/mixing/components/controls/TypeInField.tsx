import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { parseTypedValue } from '../../utils/parseTypedValue'

interface TypeInFieldProps {
  /** What the field starts with: the value as shown. */
  initial: string
  unit: string | null
  label: string
  onCommit: (value: number) => void
  onClose: () => void
}

/** A value typed in, its units understood ("-6", "120hz", "2k"): Enter or leaving it sets it, Escape cancels. */
export function TypeInField({
  initial,
  unit,
  label,
  onCommit,
  onClose,
}: TypeInFieldProps) {
  const { t } = useTranslation('mixing')
  const [text, setText] = useState(initial)
  const [invalid, setInvalid] = useState(false)

  const commit = () => {
    const value = parseTypedValue(text, unit)
    if (value === null) {
      setInvalid(true)
      return
    }
    onCommit(value)
    onClose()
  }

  return (
    <input
      autoFocus
      aria-label={t('controls.typeLabel', { name: label })}
      aria-invalid={invalid || undefined}
      data-testid="mixing-type-in"
      value={text}
      onChange={(event) => {
        setText(event.target.value)
        setInvalid(false)
      }}
      onFocus={(event) => event.target.select()}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Enter') commit()
        if (event.key === 'Escape') onClose()
      }}
      onBlur={() =>
        parseTypedValue(text, unit) === null ? onClose() : commit()
      }
      className={`h-7 w-full min-w-0 rounded-md border bg-field px-1 text-center text-xs tabular-nums text-fg outline-none focus:ring-1 focus:ring-focus ${
        invalid ? 'border-fg' : 'border-line'
      }`}
    />
  )
}
