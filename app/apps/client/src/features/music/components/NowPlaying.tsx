import { Music } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { PlayingBars } from './PlayingBars'
import type { QueueItem } from '../types'
import { trackTitle } from '../utils'

interface NowPlayingProps {
  currentTrack: QueueItem | null
  isPlaying: boolean
}

/** The track's tile: on a phone, bars bouncing in it while the track plays. */
function TrackArt({ isPlaying }: { isPlaying: boolean }) {
  const note = <Music className="h-6 w-6 text-fg-hint" strokeWidth={1.25} />
  return (
    <div
      data-testid="music-now-playing-art"
      data-playing={isPlaying || undefined}
      className="h-12 w-12 rounded-lg bg-field flex items-center justify-center shrink-0"
    >
      {isPlaying ? (
        <>
          <PlayingBars
            animated
            size="h-6 w-6"
            className="text-live lg:hidden"
          />
          <span className="hidden lg:contents">{note}</span>
        </>
      ) : (
        note
      )}
    </div>
  )
}

export function NowPlaying({ currentTrack, isPlaying }: NowPlayingProps) {
  const { t } = useTranslation('music')

  if (!currentTrack) {
    return (
      <div className="flex items-center gap-3">
        <TrackArt isPlaying={false} />
        <div>
          <p className="text-sm text-fg-hint">{t('player.noTrack')}</p>
        </div>
      </div>
    )
  }

  const displayTitle = trackTitle(currentTrack)

  return (
    <div className="flex items-center gap-3">
      <TrackArt isPlaying={isPlaying} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium truncate text-fg">{displayTitle}</p>
        {currentTrack.artist && (
          <p className="text-xs text-fg-hint truncate">{currentTrack.artist}</p>
        )}
      </div>
    </div>
  )
}
