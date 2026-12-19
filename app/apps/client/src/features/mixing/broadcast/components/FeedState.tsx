import { useTranslation } from 'react-i18next'

import type { FeedStatus } from '../types'

const DOT: Record<FeedStatus['state'], string> = {
  starting: 'bg-line-strong',
  listening: 'bg-line-strong',
  connected: 'bg-ok',
  down: 'bg-danger',
}

/** A feed's state in words with its dot: green while it is read, rose when it is down. */
export function FeedState({ feed }: { feed: FeedStatus }) {
  const { t } = useTranslation('mixing')
  return (
    <span
      className="flex items-center gap-1.5 text-fg-label"
      data-testid={`broadcast-feed-${feed.id}`}
      data-state={feed.state}
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 shrink-0 rounded-full ${DOT[feed.state]}`}
      />
      {t(`broadcast.onAir.feed.${feed.state}`, {
        leg: t(`broadcast.onAir.${feed.id}`),
      })}
    </span>
  )
}
