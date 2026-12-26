import { CheckCircle2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'

interface FeedbackSuccessProps {
  onClose: () => void
}

/** Shown once Church Hub has received the feedback. */
export function FeedbackSuccess({ onClose }: FeedbackSuccessProps) {
  const { t } = useTranslation()
  return (
    <div
      data-testid="feedback-success"
      role="status"
      className="flex flex-col items-center px-4 py-6 text-center"
    >
      <CheckCircle2 strokeWidth={1.5} size={28} className="mb-3 text-ok" />
      <p className="mb-1 text-base font-medium text-fg">
        {t('common:feedback.successTitle')}
      </p>
      <p className="mb-4 max-w-sm text-sm text-fg-label">
        {t('common:feedback.successBody')}
      </p>
      <Button autoFocus data-testid="feedback-done" onClick={onClose}>
        {t('common:buttons.ok')}
      </Button>
    </div>
  )
}
