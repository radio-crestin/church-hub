import { useLocation } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { MusicBarProgressLine } from './MusicBarProgressLine'
import { MusicTrackLink } from './MusicTrackLink'
import { PlayerControls } from './PlayerControls'
import { useServerAudioPlayer } from '../hooks'
import { isMusicPage } from '../utils'

/**
 * The track playing and its controls, one row at the bottom of a phone's
 * page, only while the music plays: a hairline for how far it is, the track,
 * previous, pause and next.
 */
export function MusicBarPlayer() {
  const { t } = useTranslation('music')
  const player = useServerAudioPlayer()
  const { pathname } = useLocation()
  const { state, currentTrack } = player

  if (!state.isPlaying || !currentTrack || isMusicPage(pathname)) return null

  return (
    <section
      aria-label={t('player.nowPlaying')}
      data-testid="music-bar"
      className="relative shrink-0 touch-manipulation select-none border-t border-line bg-panel [-webkit-tap-highlight-color:transparent]"
    >
      <MusicBarProgressLine
        currentTime={state.currentTime}
        duration={state.duration}
      />
      <div className="flex h-13 items-center gap-2 px-3">
        <MusicTrackLink
          track={currentTrack}
          isPlaying={state.isPlaying}
          className="flex-1"
          testId="music-bar-track"
        />
        <PlayerControls
          isPlaying={state.isPlaying}
          isPreparing={state.isPreparing}
          canPlayPrevious={player.canPlayPrevious}
          canPlayNext={player.canPlayNext}
          onPlayPause={player.togglePlayPause}
          onPrevious={player.previous}
          onNext={player.next}
          touch
        />
      </div>
    </section>
  )
}
