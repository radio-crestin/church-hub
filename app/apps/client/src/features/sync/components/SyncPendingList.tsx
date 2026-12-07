import { CheckCircle2, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SyncPendingCounts } from './SyncPendingCounts'
import { SyncPendingRow } from './SyncPendingRow'
import { useSyncPending } from '../hooks/useSyncPending'

/** Newest queued changes listed at first, and added by each "Show more". */
const PAGE_SIZE = 20

/** The server lists at most this many, so the page never renders thousands. */
const MAX_LISTED = 100

/**
 * "To send from this computer": how many local changes wait to upload, per
 * kind, and the newest few of them. A first upload queues the whole library,
 * so only a short preview is ever fetched and rendered. Polls alongside the
 * status query and is invalidated by the `sync_applied` WebSocket event and
 * the Sync now mutation (both touch the `['sync']` prefix).
 */
export function SyncPendingList() {
  const { t } = useTranslation('settings')
  const [limit, setLimit] = useState(PAGE_SIZE)
  const { data, isPlaceholderData } = useSyncPending(limit)

  const total = data?.total ?? 0
  const listed = data?.pending ?? []
  const canShowMore = listed.length < total && limit < MAX_LISTED

  return (
    <div
      data-testid="sync-pending-list"
      className="rounded-xl border border-line p-4"
    >
      <h4 className="text-sm font-medium text-fg">
        {t('sections.sync.changes.toSend')}
      </h4>
      {!data || total === 0 ? (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-fg-hint">
          <CheckCircle2 strokeWidth={1.75} className="h-3.5 w-3.5 text-ok" />
          {t('sections.sync.changes.empty')}
        </p>
      ) : (
        <>
          <SyncPendingCounts counts={data.counts} />
          <ul className="mt-2 divide-y divide-line">
            {listed.map((entry) => (
              <SyncPendingRow
                key={`${entry.entityType}:${entry.entityUuid}`}
                entry={entry}
              />
            ))}
          </ul>
          {listed.length < total && (
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="text-xs text-fg-hint tabular-nums">
                {t('sections.sync.changes.pendingListed', {
                  listed: listed.length,
                  total,
                })}
              </p>
              {canShowMore && (
                <button
                  type="button"
                  onClick={() => setLimit((current) => current + PAGE_SIZE)}
                  disabled={isPlaceholderData}
                  className="inline-flex flex-shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-fg-label hover:bg-hover hover:text-fg disabled:opacity-50"
                >
                  {isPlaceholderData && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  {t('sections.sync.changes.showMore')}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
