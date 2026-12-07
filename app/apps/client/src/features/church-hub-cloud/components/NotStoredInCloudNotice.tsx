import { KeyRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/**
 * What Church Hub Cloud never keeps: API keys, passwords and the accounts
 * signed in to. They are typed again after a restore; only a backup file
 * exported by hand carries them. Any cloud sync or cloud backup screen can
 * show it.
 */
export function NotStoredInCloudNotice() {
  const { t } = useTranslation('settings')

  return (
    <div
      className="flex items-start gap-3 rounded-lg bg-field p-3"
      data-testid="not-stored-in-cloud"
    >
      <KeyRound
        strokeWidth={1.5}
        className="mt-0.5 h-4 w-4 shrink-0 text-fg-label"
      />
      <p className="text-xs text-fg-label">
        {t('sections.churchHubCloud.notStored')}
      </p>
    </div>
  )
}
