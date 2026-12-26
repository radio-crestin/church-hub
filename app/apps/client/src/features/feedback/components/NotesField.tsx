import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'

import { labelClass, textareaClass } from '../utils/fieldClasses'

export const NOTES_MAX_LENGTH = 5000

interface NotesFieldProps {
  value: string
  onChange: (value: string) => void
  disabled: boolean
  ref?: Ref<HTMLTextAreaElement>
}

/** What the user would like, in their words. Optional. */
export function NotesField({
  value,
  onChange,
  disabled,
  ref,
}: NotesFieldProps) {
  const { t } = useTranslation()
  return (
    <div>
      <label htmlFor="feedback-notes" className={labelClass}>
        {t('common:feedback.notesLabel')}
        <span className="font-normal text-fg-hint">
          {` ${t('common:feedback.optional')}`}
        </span>
      </label>
      <textarea
        ref={ref}
        id="feedback-notes"
        data-testid="feedback-notes"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t('common:feedback.notesPlaceholder')}
        maxLength={NOTES_MAX_LENGTH}
        rows={3}
        disabled={disabled}
        className={`${textareaClass} resize-y`}
      />
      <p
        data-testid="feedback-notes-counter"
        className="mt-1 text-right text-xs text-fg-hint"
      >
        {value.length} / {NOTES_MAX_LENGTH}
      </p>
    </div>
  )
}
