import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useSongUpdates } from './useSongUpdates'

/** Syncs the songs waiting for approval on a click, and says how it went. */
export function useSyncNow() {
  const { t } = useTranslation('songDiscovery')
  const { showToast } = useToast()
  const { syncPending, isSyncing, isRunning } = useSongUpdates()

  /** `count`: how many wait. True once they are synced. */
  const syncNow = async (count: number): Promise<boolean> => {
    try {
      await syncPending()
      showToast(t('notification.syncDone', { count }), 'success')
      return true
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      showToast(t('notification.syncFailed', { error: message }), 'error')
      return false
    }
  }
  return { syncNow, isSyncing, isBusy: isSyncing || isRunning }
}
