import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { heavyJobErrorText } from '~/utils/heavyJobErrorText'

/**
 * Tells how a background sync ended, once it ends while the page is open:
 * "synced" or its error. The row shows the same state (its time, its error).
 */
export function useAnnounceSyncEnd(
  name: string,
  syncing: boolean,
  lastError: string | null,
) {
  const { t } = useTranslation('songDiscovery')
  const { showToast } = useToast()
  const wasSyncing = useRef(syncing)
  useEffect(() => {
    if (wasSyncing.current && !syncing) {
      showToast(
        lastError
          ? t('songSources.share.failed', {
              error: heavyJobErrorText(lastError),
            })
          : t('songSources.publish.synced', { name }),
        lastError ? 'error' : 'success',
      )
    }
    wasSyncing.current = syncing
  }, [syncing, lastError, name, showToast, t])
}
