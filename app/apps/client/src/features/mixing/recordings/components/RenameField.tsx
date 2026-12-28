import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'

interface RenameFieldProps {
  name: string
  onSave: (name: string) => void
  onCancel: () => void
}

/** A recording's name, edited in place: Enter or leaving the field saves, Escape cancels. */
export function RenameField({ name, onSave, onCancel }: RenameFieldProps) {
  const { t } = useTranslation('mixing')
  const [value, setValue] = useState(name)
  const ref = useRef<HTMLInputElement>(null)
  useEffectOnChange(() => ref.current?.select(), [])
  const save = () => {
    const clean = value.trim()
    if (clean && clean !== name) onSave(clean)
    else onCancel()
  }
  return (
    <input
      ref={ref}
      value={value}
      aria-label={t('recordings.row.rename')}
      data-testid="mixing-recordings-rename"
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') save()
        if (e.key === 'Escape') onCancel()
      }}
      className="h-8 w-full min-w-0 rounded-lg bg-field px-2 text-sm text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus max-md:h-10 max-md:text-base"
    />
  )
}
