import { Loader2, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useSyncNowWithToast } from '~/features/sync'
import { Button } from '~/ui/button'

/** Syncs the church now, saying how it went. */
export function SyncNowButton() {
  const { t } = useTranslation('settings')
  const syncNow = useSyncNowWithToast()
  return (
    <Button
      size="sm"
      className="max-md:min-h-11"
      disabled={syncNow.isPending}
      onClick={syncNow.run}
      data-testid="cloud-details-sync-now"
    >
      {syncNow.isPending ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <RefreshCw strokeWidth={1.5} className="h-4 w-4" />
      )}
      {syncNow.isPending
        ? t('sections.sync.now.syncing')
        : t('sections.sync.now.button')}
    </Button>
  )
}
