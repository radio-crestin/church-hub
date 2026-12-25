import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useSongUpdates } from './useSongUpdates'

/** Brings in the songs waiting for approval, and says how it went. */
export function useSyncWaitingSongs() {
  const { t } = useTranslation('songDiscovery')
  const { showToast } = useToast()
  const { pendingCount, syncPending, isSyncing, isRunning } = useSongUpdates()

  const syncNow = async () => {
    try {
      await syncPending()
      showToast(t('notification.syncDone', { count: pendingCount }), 'success')
    } catch (error) {
      showToast(t('notification.syncFailed', { error: String(error) }), 'error')
    }
  }

  return {
    waitingCount: pendingCount,
    label: t('button.syncPending', { count: pendingCount }),
    syncNow: () => void syncNow(),
    isSyncing,
    isBlocked: isSyncing || isRunning,
  }
}
