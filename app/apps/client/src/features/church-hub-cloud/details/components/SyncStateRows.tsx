import { useTranslation } from 'react-i18next'

import type { SyncStatus } from '~/features/sync'
import { formatRelativeTime } from '~/features/sync/utils/formatRelativeTime'
import { syncErrorText } from '~/features/sync/utils/syncErrorText'
import { DetailRow } from './DetailRow'

/** When the church last synced here, what still waits to go up, and the last error. */
export function SyncStateRows({ status }: { status: SyncStatus }) {
  const { t, i18n } = useTranslation('settings')
  const key = 'sections.cloudDetails'
  const { lastSyncAt, pendingCount, lastError } = status

  return (
    <>
      <DetailRow label={t(`${key}.lastSync`)} testId="cloud-details-last-sync">
        {lastSyncAt ? (
          <time
            dateTime={new Date(lastSyncAt).toISOString()}
            data-tooltip={new Date(lastSyncAt).toLocaleString(i18n.language)}
          >
            {formatRelativeTime(lastSyncAt, i18n.language)}
          </time>
        ) : (
          t(`${key}.never`)
        )}
      </DetailRow>
      <DetailRow label={t(`${key}.pending`)} testId="cloud-details-pending">
        <span className="tabular-nums">
          {pendingCount > 0
            ? t(`${key}.pendingCount`, { count: pendingCount })
            : t(`${key}.upToDate`)}
        </span>
      </DetailRow>
      {lastError && (
        <DetailRow label={t(`${key}.lastError`)} testId="cloud-details-error">
          {syncErrorText(lastError)}
        </DetailRow>
      )}
    </>
  )
}
