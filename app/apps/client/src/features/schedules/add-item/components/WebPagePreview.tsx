import { Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  WebPagePicture,
  type WebPageTrial,
} from '~/features/presentation/web-page'

/** The page an address leads to, or what is wrong with it. */
export function WebPagePreview({ trial }: { trial: WebPageTrial }) {
  const { t } = useTranslation('presentation')

  if (trial.pageId) return <WebPagePicture pageId={trial.pageId} />
  if (trial.isTrying) {
    return (
      <p className="flex items-center gap-2 text-sm text-fg-label">
        <Loader2 size={16} strokeWidth={1.5} className="animate-spin" />
        {t('webPage.loading')}
      </p>
    )
  }
  if (!trial.error) return null
  return (
    <p
      role="status"
      data-testid="add-item-problem"
      className={`text-sm ${trial.url ? 'text-warning' : 'text-danger'}`}
    >
      {t(`webPage.errors.${trial.error}`)}
    </p>
  )
}
