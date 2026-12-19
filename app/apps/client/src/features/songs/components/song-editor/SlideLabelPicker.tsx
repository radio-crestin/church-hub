import { Plus, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PickerDialog } from './PickerDialog'
import { SLIDE_LABELS } from '../../utils/slideLabels'

interface SlideLabelPickerProps {
  /** The slide's place in the song, from 1. */
  number: number
  /** The label it has now. */
  current: string
  /** Whether the song filled it in (no label chosen for it). */
  isAuto: boolean
  /** The label the song would give it. */
  autoLabel: string
  /** A label chosen for the slide, or null to let the song fill it in. */
  onPick: (label: string | null) => void
  onClose: () => void
}

/**
 * A slide's label, chosen by hand: one of the usual ones (V1, C1, Bridge, …),
 * one typed, or back to the one the song fills in (`autoSlideLabels`).
 */
export function SlideLabelPicker({
  number,
  current,
  isAuto,
  autoLabel,
  onPick,
  onClose,
}: SlideLabelPickerProps) {
  const { t } = useTranslation('songs')
  const [typed, setTyped] = useState('')
  const own = typed.trim()

  const choice = (selected: boolean) =>
    `min-h-11 rounded-md px-1 text-sm font-semibold transition-colors sm:min-h-9 ${
      selected
        ? 'bg-field text-fg ring-2 ring-inset ring-focus'
        : 'text-fg hover:bg-hover'
    }`

  return (
    <PickerDialog
      title={t('textEditor.labelFor', { number })}
      onClose={onClose}
      testId="slide-label-picker"
    >
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
        <button
          type="button"
          onClick={() => onPick(null)}
          aria-pressed={isAuto}
          data-testid="slide-label-auto"
          className={`mb-2 flex w-full items-center justify-center gap-1.5 ${choice(isAuto)}`}
        >
          <Sparkles size={14} className="text-fg-hint" />
          {t('textEditor.labelAuto', { label: autoLabel })}
        </button>
        <div className="grid grid-cols-4 gap-1">
          {SLIDE_LABELS.map((label) => (
            <button
              key={label}
              type="button"
              onClick={() => onPick(label)}
              aria-pressed={!isAuto && label === current}
              data-testid="slide-label-option"
              className={`leading-tight break-words ${choice(!isAuto && label === current)}`}
            >
              {label}
            </button>
          ))}
        </div>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (own) onPick(own)
          }}
        >
          <input
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder={t('textEditor.labelOwn')}
            aria-label={t('textEditor.labelOwn')}
            enterKeyHint="done"
            maxLength={24}
            data-testid="slide-label-input"
            className="min-h-11 min-w-0 flex-1 rounded-md border border-line bg-field px-3 text-base text-fg placeholder:text-fg-hint focus:outline-none focus:ring-2 focus:ring-focus sm:min-h-9 sm:text-sm"
          />
          {own && (
            <button
              type="submit"
              data-testid="slide-label-use"
              className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-white hover:bg-primary/90 sm:min-h-9"
            >
              <Plus size={14} />
              {t('textEditor.labelUse')}
            </button>
          )}
        </form>
      </div>
    </PickerDialog>
  )
}
