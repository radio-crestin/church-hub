import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { Input } from '~/ui/input'
import { createLogger } from '~/utils/logger'

const logger = createLogger('mixing:agents')

interface InlineTextFormProps {
  /** The field's name for screen readers. */
  label: string
  placeholder?: string
  initial?: string
  submitLabel: string
  /** Resolves when it is saved: an add field empties, an edit closes. */
  onSubmit: (text: string) => Promise<unknown>
  /** An edit: Cancel (and Escape) leaves it as it was. */
  onCancel?: () => void
  /** Fields before the text (a memory row's topic). */
  before?: ReactNode
  autoFocus?: boolean
  testId: string
}

/** One line of text and its button: adding a memory row or a sound note, or editing one in place. */
export function InlineTextForm({
  label,
  placeholder,
  initial = '',
  submitLabel,
  onSubmit,
  onCancel,
  before,
  autoFocus,
  testId,
}: InlineTextFormProps) {
  const { t } = useTranslation('common')
  const [text, setText] = useState(initial)
  const [saving, setSaving] = useState(false)
  const submit = async () => {
    if (!text.trim() || saving) return
    setSaving(true)
    try {
      await onSubmit(text.trim())
      setText('')
    } catch (error) {
      // The text stays to try again; the caller shows why it failed.
      logger.warn('Saving the text failed', error)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      data-testid={testId}
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      {before}
      <Input
        aria-label={label}
        placeholder={placeholder}
        value={text}
        autoFocus={autoFocus}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && onCancel) onCancel()
        }}
        data-testid={`${testId}-text`}
        className="min-w-0 flex-1 basis-48 max-md:h-11"
      />
      <span className="flex shrink-0 gap-2">
        {onCancel && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCancel}
            className="max-md:h-11"
          >
            {t('buttons.cancel')}
          </Button>
        )}
        <Button
          type="submit"
          variant={onCancel ? 'primary' : 'secondary'}
          size="sm"
          disabled={saving || !text.trim()}
          data-testid={`${testId}-submit`}
          className="max-md:h-11"
        >
          {submitLabel}
        </Button>
      </span>
    </form>
  )
}
