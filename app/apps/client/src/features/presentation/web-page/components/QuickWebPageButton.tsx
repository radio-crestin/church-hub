import { Globe, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { PHONE_BAR_LABEL } from '~/ui/layout/phone-bar-label'
import { useQuickWebPage } from '../hooks/useQuickWebPage'

/**
 * Beside Share: opens a new page for the operator alone, to show when it is
 * needed. One left open for later has its name on the button, which goes back to it.
 */
export function QuickWebPageButton() {
  const { t } = useTranslation('presentation')
  const quick = useQuickWebPage()
  if (!quick) return null
  const { waitingTitle: title, isOpening, open } = quick
  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={open}
      disabled={isOpening}
      aria-label={
        title ? t('webPage.backToPage', { title }) : t('webPage.openNew')
      }
      data-testid="control-room-web-page"
      className="gap-2"
    >
      {isOpening ? (
        <Loader2 size={16} strokeWidth={1.5} className="animate-spin" />
      ) : (
        <Globe size={16} strokeWidth={1.5} />
      )}
      <span className={`max-w-40 truncate ${PHONE_BAR_LABEL}`}>
        {title ?? t('webPage.title')}
      </span>
    </Button>
  )
}
