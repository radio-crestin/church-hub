import { Loader2, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { secondaryButton } from './buttonStyles'

interface SyncNowButtonProps {
  /** A sync runs (in the background, or this click's request is in flight). */
  syncing: boolean
  onSync: () => void
}

/** "Sync now", which reads "Syncing…" and waits while a sync runs. */
export function SyncNowButton({ syncing, onSync }: SyncNowButtonProps) {
  const { t } = useTranslation('songDiscovery')
  return (
    <button
      type="button"
      onClick={onSync}
      disabled={syncing}
      className={secondaryButton}
    >
      {syncing ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <RefreshCw className="h-4 w-4" />
      )}
      {syncing
        ? t('songSources.publish.syncing')
        : t('songSources.publish.syncNow')}
    </button>
  )
}
