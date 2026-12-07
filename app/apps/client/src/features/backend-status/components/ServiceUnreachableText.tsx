import { AlertTriangle } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/**
 * Next to a sign-in that needs Church Hub's backend while it doesn't answer:
 * "the service isn't responding, try again later", in grey, never a dialog.
 */
export function ServiceUnreachableText() {
  const { t } = useTranslation('common')
  return (
    <p
      className="mt-2 flex items-start gap-1.5 text-xs text-fg"
      role="alert"
      data-testid="service-unreachable"
    >
      <AlertTriangle
        strokeWidth={2}
        className="mt-0.5 h-3 w-3 shrink-0 text-fg-label"
      />
      {t('errors.serviceUnreachable')}
    </p>
  )
}
