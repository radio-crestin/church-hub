import { useTranslation } from 'react-i18next'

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

/** When this computer last synced, what waits to go out, and the next try if there is one. */
export function SyncFacts({
  sync,
  nextRetryAt = null,
}: {
  sync: BackendStatus['sync']
  nextRetryAt?: number | null
}) {
  const { t, i18n } = useTranslation('sidebar')
  return (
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
      {nextRetryAt !== null && (
        <div>
          {t('backendStatus.sync.nextTry', {
            time: timeOf(nextRetryAt, i18n.language),
          })}
        </div>
      )}
    </dl>
  )
}
