import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { takeChurchRemoved } from '~/features/public-app/service/churchBinding'

/** Said once on the start screen: the church took this phone's invite back. */
export function ChurchRemovedNotice() {
  const { t } = useTranslation('publicApp')
  const [removed] = useState(takeChurchRemoved)
  if (!removed) return null
  return (
    <div
      role="status"
      data-testid="phone-church-removed"
      className="space-y-1 rounded-xl border border-line bg-panel p-3"
    >
      <p className="text-sm font-medium text-fg">{t('removed.title')}</p>
      <p className="text-sm text-fg-label">{t('removed.body')}</p>
    </div>
  )
}
