import { useTranslation } from 'react-i18next'

/**
 * Why the owner's actions aren't offered: someone else on this computer
 * signed in with the owner's Google account, and only they may use it.
 */
export function OwnerSessionElsewhere() {
  const { t } = useTranslation('settings')
  return (
    <p
      className="mb-2 text-xs text-fg-hint"
      data-testid="cloud-owner-elsewhere"
    >
      {t('sections.cloudSync.owner.otherUser')}
    </p>
  )
}
