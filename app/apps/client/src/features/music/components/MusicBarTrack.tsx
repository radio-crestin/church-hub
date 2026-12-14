import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { PlayingBars } from './PlayingBars'
import type { QueueItem } from '../types'

interface MusicBarTrackProps {
  track: QueueItem
  isPlaying: boolean
}

/** The track in the music bar: its title and artist, a link to Music. */
export function MusicBarTrack({ track, isPlaying }: MusicBarTrackProps) {
  const { t } = useTranslation('music')
  const title = track.title || track.filename

  return (
    <Link
      to="/music"
      aria-label={t('bar.openMusic', { title })}
      data-testid="music-bar-track"
      className="flex min-w-0 flex-1 items-center gap-3 rounded-lg py-1 pr-2 [-webkit-touch-callout:none] hover:bg-hover active:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-field">
        <PlayingBars
          animated={isPlaying}
          className={isPlaying ? 'text-live' : 'text-fg-label'}
        />
      </span>
      <span className="min-w-0">
        <span
          className="block truncate text-sm font-medium text-fg"
          data-testid="music-bar-title"
        >
          {title}
        </span>
        {track.artist && (
          <span className="block truncate text-xs text-fg-hint">
            {track.artist}
          </span>
        )}
      </span>
    </Link>
  )
}
