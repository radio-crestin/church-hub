import { useQueryClient } from '@tanstack/react-query'
import { Loader2, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useSyncNow } from '~/features/sync/hooks/useSyncNow'
import { Button } from '~/ui/button'
import { SyncAfterService } from './SyncAfterService'
import { SyncFacts } from './SyncFacts'
import { UpdateToSync } from './UpdateToSync'
import { backendStatusQueryKey } from '../hooks/useBackendStatus'
import type { BackendStatus } from '../service/backendStatus'

/** What the "not synced" indicator explains when opened. */
export function BackendStatusDetails({
  status,
  onLeave,
}: {
  status: BackendStatus
  /** Hears that a button in it opens another page. */
  onLeave: () => void
}) {
  const { t } = useTranslation('sidebar')
  const syncNow = useSyncNow()
  const queryClient = useQueryClient()
  const { sync, relay } = status
  const syncDown =
    sync.enabled &&
    sync.unreachableSince !== null &&
    !sync.updateRequired &&
    !sync.waitsForService
  const relayDown = relay.enabled && relay.unreachableSince !== null

  return (
    <div className="space-y-3 text-sm" data-testid="backend-status-details">
      {sync.updateRequired && <UpdateToSync sync={sync} onLeave={onLeave} />}
      {!sync.updateRequired && sync.waitsForService && (
        <SyncAfterService sync={sync} />
      )}
      {syncDown && (
        <section className="space-y-1">
          <h3 className="font-medium text-fg">
            {t('backendStatus.sync.title')}
          </h3>
          <p className="text-xs text-fg-hint">
            {t('backendStatus.sync.description')}
          </p>
          <SyncFacts sync={sync} nextRetryAt={sync.nextRetryAt} />
          <Button
            size="sm"
            variant="secondary"
            className="mt-2 max-md:min-h-11"
            disabled={syncNow.isPending}
            onClick={() =>
              syncNow.mutate(undefined, {
                onSettled: () =>
                  queryClient.invalidateQueries({
                    queryKey: backendStatusQueryKey,
                  }),
              })
            }
            data-testid="backend-status-retry"
          >
            {syncNow.isPending ? (
              <Loader2
                strokeWidth={1.75}
                className="h-3.5 w-3.5 animate-spin"
              />
            ) : (
              <RefreshCw strokeWidth={1.75} className="h-3.5 w-3.5" />
            )}
            {t('backendStatus.sync.retry')}
          </Button>
        </section>
      )}
      {relayDown && (
        <section
          className={`space-y-1 ${syncDown || sync.updateRequired || sync.waitsForService ? 'border-t border-line pt-3' : ''}`}
        >
          <h3 className="font-medium text-fg">
            {t('backendStatus.relay.title')}
          </h3>
          <p className="text-xs text-fg-hint">
            {t('backendStatus.relay.description')}
          </p>
        </section>
      )}
    </div>
  )
}
