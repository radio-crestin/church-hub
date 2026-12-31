import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useSyncNow } from './useSyncNow'
import type { SyncNowResult } from '../service'
import { UPDATE_REQUIRED } from '../utils/isTooOldToSync'
import { syncErrorText } from '../utils/syncErrorText'

/** The toast key of a finished "Sync now", and its tone. */
function outcomeOf(result: SyncNowResult): {
  key: string
  tone: 'success' | 'error'
} {
  if (!result.success) return { key: 'syncFailed', tone: 'error' }
  if (result.skipped === 'disabled')
    return { key: 'syncDisabled', tone: 'error' }
  if (result.skipped === 'not_connected') {
    return { key: 'syncNotConnected', tone: 'error' }
  }
  if (result.skipped === 'after_service') {
    return { key: 'syncAfterService', tone: 'success' }
  }
  if (result.skipped === 'no_changes') {
    return { key: 'syncUpToDate', tone: 'success' }
  }
  if (result.applied) return { key: 'syncApplied', tone: 'success' }
  return { key: 'syncComplete', tone: 'success' }
}

/** "Sync now", saying in a toast how it went. */
export function useSyncNowWithToast() {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const syncNow = useSyncNow()

  const run = useCallback(async () => {
    try {
      const result = await syncNow.mutateAsync()
      const { key, tone } = outcomeOf(result)
      showToast(
        t(`sections.sync.toast.${key}`, {
          error: syncErrorText(result.error ?? ''),
          count: result.applied ?? 0,
        }),
        tone,
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      showToast(
        message === UPDATE_REQUIRED
          ? t('sections.sync.toast.updateRequired')
          : t('sections.sync.toast.syncFailed', {
              error: syncErrorText(message),
            }),
        'error',
      )
    }
  }, [syncNow, showToast, t])

  return { run, isPending: syncNow.isPending }
}
