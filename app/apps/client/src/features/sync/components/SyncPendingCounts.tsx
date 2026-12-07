import { useTranslation } from 'react-i18next'

import type { SyncEntityType, SyncPendingSummary } from '../service'

/** "2,000 songs · 3 categories": the queued changes per kind, most first. */
export function SyncPendingCounts({
  counts,
}: {
  counts: SyncPendingSummary['counts']
}) {
  const { t } = useTranslation('settings')

  const parts = (Object.entries(counts) as [SyncEntityType, number][])
    .sort(([, a], [, b]) => b - a)
    .map(([entityType, count]) =>
      t(`sections.sync.changes.pendingKind.${entityType}`, { count }),
    )

  return (
    <p className="mt-1 text-sm text-fg-body tabular-nums">
      {parts.join(' · ')}
    </p>
  )
}
