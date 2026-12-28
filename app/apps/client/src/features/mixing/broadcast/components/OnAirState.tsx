import { useTranslation } from 'react-i18next'

import { FeedState } from './FeedState'
import type { BroadcastStatus } from '../types'

/** What the stream's sound went through: how often it fell back to the backup, and each feed's state. Nothing while there is neither. */
export function OnAirState({ status }: { status: BroadcastStatus }) {
  const { t } = useTranslation('mixing')
  const failovers = status.output?.failovers ?? 0
  const feeds = status.output?.feeds ?? []
  if (failovers === 0 && feeds.length === 0) return null
  return (
    <p
      data-testid="broadcast-onair-state"
      className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-sm"
    >
      {failovers > 0 && (
        <span className="text-warning">
          {t('broadcast.onAir.failovers', { count: failovers })}
        </span>
      )}
      {feeds.map((feed) => (
        <FeedState key={feed.id} feed={feed} />
      ))}
    </p>
  )
}
