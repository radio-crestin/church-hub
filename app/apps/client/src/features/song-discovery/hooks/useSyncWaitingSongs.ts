import { useTranslation } from 'react-i18next'

import { useSongUpdates } from './useSongUpdates'
import { useSyncNow } from './useSyncNow'

/** The songs waiting for approval, and a click that brings them in. */
export function useSyncWaitingSongs() {
  const { t } = useTranslation('songDiscovery')
  const { pendingCount } = useSongUpdates()
  const { syncNow, isSyncing, isBusy } = useSyncNow()

  return {
    waitingCount: pendingCount,
    label: t('button.syncPending', { count: pendingCount }),
    syncNow: () => void syncNow(pendingCount),
    isSyncing,
    isBlocked: isBusy,
  }
}
