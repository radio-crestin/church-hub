import { useQueryClient } from '@tanstack/react-query'
import { Loader2, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useSyncNow } from '~/features/sync/hooks/useSyncNow'
import { Button } from '~/ui/button'
import { backendStatusQueryKey } from '../hooks/useBackendStatus'
import type { BackendStatus } from '../service/backendStatus'

const timeOf = (ms: number, locale: string) =>
  new Date(ms).toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
  })

const dateTimeOf = (ms: number, locale: string) =>
  new Date(ms).toLocaleString(locale, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })

/** What the "not synced" indicator explains when opened. */
export function BackendStatusDetails({ status }: { status: BackendStatus }) {
  const { t, i18n } = useTranslation('sidebar')
  const syncNow = useSyncNow()
  const queryClient = useQueryClient()
  const { sync, relay } = status
  const syncDown = sync.enabled && sync.unreachableSince !== null
  const relayDown = relay.enabled && relay.unreachableSince !== null

  return (
    <div className="space-y-3 text-sm" data-testid="backend-status-details">
      {syncDown && (
        <section className="space-y-1">
          <h3 className="font-medium text-fg">
            {t('backendStatus.sync.title')}
          </h3>
          <p className="text-xs text-fg-hint">
            {t('backendStatus.sync.description')}
          </p>
          <dl className="space-y-0.5 pt-1 text-xs text-fg-label tabular-nums">
            <div data-testid="backend-status-last-sync">
              {t('backendStatus.sync.lastSync', {
                time: sync.lastSyncAt
                  ? dateTimeOf(sync.lastSyncAt, i18n.language)
                  : t('backendStatus.sync.never'),
              })}
            </div>
            <div data-testid="backend-status-pending">
              {t('backendStatus.sync.pending', { count: sync.pendingCount })}
            </div>
            {sync.nextRetryAt !== null && (
              <div>
                {t('backendStatus.sync.nextTry', {
                  time: timeOf(sync.nextRetryAt, i18n.language),
                })}
              </div>
            )}
          </dl>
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
          className={`space-y-1 ${syncDown ? 'border-t border-line pt-3' : ''}`}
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
