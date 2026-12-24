import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { PlayingBars } from './PlayingBars'
import type { QueueItem } from '../types'
import { trackTitle } from '../utils'

interface MusicTrackLinkProps {
  track: QueueItem
  isPlaying: boolean
  /** One line, the bars in an icon's place: the sidebar's row. */
  compact?: boolean
  /** Its size in the row: `flex-1`, a height. */
  className: string
  testId: string
}

/** The track playing, its title and artist: a link to Music. */
export function MusicTrackLink({
  track,
  isPlaying,
  compact = false,
  className,
  testId,
}: MusicTrackLinkProps) {
  const { t } = useTranslation('music')
  const title = trackTitle(track)
  const bars = (
    <PlayingBars
      animated={isPlaying}
      className={isPlaying ? 'text-live' : 'text-fg-label'}
    />
  )

  return (
    <Link
      to="/music"
      aria-label={t('bar.openMusic', { title })}
      data-tooltip={title}
      data-testid={testId}
      className={`flex min-w-0 items-center gap-3 rounded-lg [-webkit-touch-callout:none] hover:bg-hover active:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${compact ? 'px-2' : 'py-1 pr-2'} ${className}`}
    >
      {compact ? (
        <span className="flex w-[18px] shrink-0 justify-center">{bars}</span>
      ) : (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-field">
          {bars}
        </span>
      )}
      <span className="min-w-0">
        <span
          className="block truncate text-sm font-medium text-fg"
          data-testid={`${testId}-title`}
        >
          {title}
        </span>
        {track.artist && !compact && (
          <span className="block truncate text-xs text-fg-hint">
            {track.artist}
          </span>
        )}
      </span>
    </Link>
  )
}
