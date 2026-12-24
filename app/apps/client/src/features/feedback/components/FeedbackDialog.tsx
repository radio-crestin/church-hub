import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { EmailField } from './EmailField'
import { FeedbackSuccess } from './FeedbackSuccess'
import { NotesField } from './NotesField'
import { ScreenshotMarkup } from './ScreenshotMarkup'
import { useSubmitFeedback } from '../hooks/useSubmitFeedback'
import type { Annotation, FeedbackValues } from '../types'
import { FEEDBACK_UI_ATTRIBUTE } from '../utils/feedbackUi'
import { isValidEmail } from '../utils/isValidEmail'

interface FeedbackDialogProps {
  screenshot: HTMLCanvasElement | null
  values: FeedbackValues
  onValuesChange: (values: FeedbackValues) => void
  annotations: Annotation[]
  onAnnotationsChange: (annotations: Annotation[]) => void
  onRetake: () => void
  hasCaptureError: boolean
  onClose: () => void
}

/** Why Send is still off, as a translation key, or null when it can go. */
function getMissingKey(
  values: FeedbackValues,
  hasPicture: boolean,
): string | null {
  if (!hasPicture && values.notes.trim() === '') {
    return 'common:feedback.contentRequired'
  }
  // The email is optional, but one that is typed must be valid.
  if (values.email.trim() && !isValidEmail(values.email)) {
    return 'common:feedback.emailInvalid'
  }
  return null
}

/**
 * One screen: the screenshot with the markup bar on top, then an optional
 * description and an optional email, then Send.
 */
export function FeedbackDialog({
  screenshot,
  values,
  onValuesChange,
  annotations,
  onAnnotationsChange,
  onRetake,
  hasCaptureError,
  onClose,
}: FeedbackDialogProps) {
  const { t } = useTranslation()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const notesRef = useRef<HTMLTextAreaElement>(null)
  const [isScreenshotIncluded, setIsScreenshotIncluded] = useState(true)
  const { state, submit } = useSubmitFeedback()
  const isSending = state === 'sending'
  const sentScreenshot = isScreenshotIncluded ? screenshot : null
  const missingKey = getMissingKey(values, sentScreenshot !== null)

  useEffect(() => {
    dialogRef.current?.showModal()
    // Ready to type, without scrolling the screenshot away.
    notesRef.current?.focus({ preventScroll: true })
  }, [])

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (isSending || missingKey) return
    void submit({
      values,
      screenshot: sentScreenshot,
      annotations: sentScreenshot ? annotations : [],
    })
  }

  const errorKey =
    state === 'rateLimited' || state === 'unreachable' || state === 'error'
      ? `common:feedback.${state}`
      : null

  return (
    <dialog
      ref={dialogRef}
      {...{ [FEEDBACK_UI_ATTRIBUTE]: '' }}
      data-testid="feedback-dialog"
      className="fixed inset-0 m-auto p-0 rounded-xl border border-line shadow-popover backdrop:bg-black/50 bg-panel w-[calc(100%-1rem)] max-w-3xl max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain"
      onCancel={(event) => {
        event.preventDefault()
        if (!isSending) onClose()
      }}
    >
      <div className="flex items-center justify-between px-4 sm:px-6 pt-4 pb-2">
        <h2 className="text-base font-semibold text-fg">
          {t('common:feedback.title')}
        </h2>
        <Button
          variant="ghost"
          size="icon"
          data-testid="feedback-close"
          onClick={onClose}
          disabled={isSending}
          className="-mr-2"
          aria-label={t('common:buttons.close')}
        >
          <X strokeWidth={1.5} size={18} />
        </Button>
      </div>

      {state === 'sent' ? (
        <FeedbackSuccess onClose={onClose} />
      ) : (
        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-4 px-4 sm:px-6 pb-4 sm:pb-6"
        >
          <ScreenshotMarkup
            screenshot={screenshot}
            annotations={annotations}
            onAnnotationsChange={onAnnotationsChange}
            isIncluded={isScreenshotIncluded}
            onIncludedChange={setIsScreenshotIncluded}
            onRetake={onRetake}
            hasCaptureError={hasCaptureError}
          />
          <NotesField
            ref={notesRef}
            value={values.notes}
            onChange={(notes) => onValuesChange({ ...values, notes })}
            disabled={isSending}
          />
          <EmailField
            value={values.email}
            onChange={(email) => onValuesChange({ ...values, email })}
            disabled={isSending}
          />
          <p className="text-xs text-fg-label">
            {t('common:feedback.privateNotice')}
          </p>
          {errorKey && (
            <p
              data-testid="feedback-error"
              className="text-sm text-danger"
              role="alert"
            >
              {t(errorKey)}
            </p>
          )}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
            {missingKey && (
              <span
                data-testid="feedback-missing-hint"
                className="text-center text-xs text-fg-label sm:text-right"
              >
                {t(missingKey)}
              </span>
            )}
            <Button
              type="submit"
              data-testid="feedback-submit"
              disabled={isSending || missingKey !== null}
            >
              {t(
                isSending
                  ? 'common:feedback.sending'
                  : 'common:feedback.submit',
              )}
            </Button>
          </div>
        </form>
      )}
    </dialog>
  )
}
