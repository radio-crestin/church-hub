import { useLocation } from '@tanstack/react-router'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
import { Button } from '~/ui/button'
import { MusicBarProgressLine } from './MusicBarProgressLine'
import { MusicTrackLink } from './MusicTrackLink'
import { PlayerControls } from './PlayerControls'
import { ProgressBar } from './ProgressBar'
import { VolumeSlider } from './VolumeSlider'
import { useMusicBarShown, useServerAudioPlayer } from '../hooks'

/** The Music page shows the same player in full, so the bar stays off it. */
function isMusicPage(pathname: string): boolean {
  return pathname === '/music' || pathname.startsWith('/music/')
}

/**
 * The track playing and its controls, one row. A phone shows it only while
 * the music plays, with a hairline for how far it is; a computer keeps it on
 * pause too, with the position, the volume and a button that closes it until
 * the music plays again.
 */
export function MusicBarPlayer() {
  const { t } = useTranslation('music')
  const player = useServerAudioPlayer()
  const isPhone = useIsPhone()
  const { pathname } = useLocation()
  const { shown, close } = useMusicBarShown(player.state, isPhone)
  const { state, currentTrack } = player

  if (!shown || !currentTrack || isMusicPage(pathname)) return null

  return (
    <section
      aria-label={t('player.nowPlaying')}
      data-testid="music-bar"
      data-state={state.isPlaying ? 'playing' : 'paused'}
      className="relative shrink-0 touch-manipulation select-none border-t border-line bg-panel [-webkit-tap-highlight-color:transparent]"
    >
      {isPhone && (
        <MusicBarProgressLine
          currentTime={state.currentTime}
          duration={state.duration}
        />
      )}
      <div className="flex h-13 items-center gap-2 px-3 md:h-14 md:gap-4 md:px-4">
        <MusicTrackLink
          track={currentTrack}
          isPlaying={state.isPlaying}
          testId="music-bar-track"
        />
        <PlayerControls
          isPlaying={state.isPlaying}
          canPlayPrevious={player.canPlayPrevious}
          canPlayNext={player.canPlayNext}
          onPlayPause={player.togglePlayPause}
          onPrevious={player.previous}
          onNext={player.next}
          touch={isPhone}
        />
        {!isPhone && (
          <>
            <div className="hidden w-72 lg:block xl:w-96">
              <ProgressBar
                currentTime={state.currentTime}
                duration={state.duration}
                onSeek={player.seek}
              />
            </div>
            <div className="hidden xl:block">
              <VolumeSlider
                volume={state.volume / 100}
                isMuted={state.isMuted}
                onVolumeChange={player.setVolume}
                onToggleMute={player.toggleMute}
              />
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={close}
              aria-label={t('bar.close')}
              title={t('bar.close')}
              data-testid="music-bar-close"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </Button>
          </>
        )}
      </div>
    </section>
  )
}
