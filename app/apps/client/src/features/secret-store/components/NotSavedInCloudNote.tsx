import { useTranslation } from 'react-i18next'

/**
 * Where data goes to the cloud or Google Drive, and before a restore from
 * there: saved keys, passwords and sign-ins never go with it.
 */
export function NotSavedInCloudNote() {
  const { t } = useTranslation('settings')
  return (
    <p className="text-xs text-fg-hint" data-testid="not-saved-in-cloud">
      {t('sections.secretStore.notInCloud')}
    </p>
  )
}
