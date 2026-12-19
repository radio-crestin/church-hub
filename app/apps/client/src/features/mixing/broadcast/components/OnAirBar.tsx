import { useTranslation } from 'react-i18next'

import { FeedState } from './FeedState'
import { ProfileMenu } from './ProfileMenu'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useBroadcastAction } from '../hooks/useBroadcastAction'
import type { BroadcastSaved, BroadcastStatus, OnAir } from '../types'

const LEGS: OnAir[] = ['mix', 'backup']

interface OnAirBarProps {
  saved: BroadcastSaved
  status: BroadcastStatus
}

/**
 * What the stream hears: the mix or the backup (the on-air one ringed in the projector's red, never a "Live" label,
 * the other one a tap away), how often it fell back, each feed's state, and the profile with why it is on.
 */
export function OnAirBar({ saved, status }: OnAirBarProps) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const onAir = useBroadcastAction<{ onAir: OnAir }>('broadcast_on_air')
  const leg = status.output?.leg ?? saved.live.onAir
  const failovers = status.output?.failovers ?? 0
  return (
    <section
      aria-label={t('broadcast.onAir.title')}
      data-testid="broadcast-onair"
      className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-line bg-panel px-4 py-3"
    >
      <div
        role="radiogroup"
        aria-label={t('broadcast.onAir.title')}
        className="flex gap-1 rounded-lg bg-field p-1"
      >
        {LEGS.map((id) => {
          const on = leg === id
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={!canControl || onAir.isPending}
              onClick={() => !on && onAir.run({ onAir: id })}
              data-testid={`broadcast-onair-leg-${id}`}
              className={`min-h-9 rounded-md px-3 text-sm font-medium focus:outline-none focus-visible:ring-1 focus-visible:ring-focus touch:min-h-11 disabled:cursor-not-allowed ${
                on
                  ? 'bg-panel text-fg ring-2 ring-live ring-inset'
                  : 'text-fg-label hover:bg-hover hover:text-fg'
              }`}
            >
              {t(`broadcast.onAir.${id}`)}
            </button>
          )
        })}
      </div>
      {failovers > 0 && (
        <span className="text-sm text-warning">
          {t('broadcast.onAir.failovers', { count: failovers })}
        </span>
      )}
      {status.output?.feeds && (
        <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {status.output.feeds.map((feed) => (
            <FeedState key={feed.id} feed={feed} />
          ))}
        </span>
      )}
      <ProfileMenu saved={saved} status={status} />
    </section>
  )
}
