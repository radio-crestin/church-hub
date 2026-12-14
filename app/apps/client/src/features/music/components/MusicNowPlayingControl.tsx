import { useLocation } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { MusicToggleButton } from './MusicToggleButton'
import { MusicTrackLink } from './MusicTrackLink'
import { MusicVolumePopover } from './MusicVolumePopover'
import { useServerAudioPlayer } from '../hooks'
import { isMusicPage } from '../utils'

const ICON_BUTTON = 'h-8 w-8 shrink-0 text-fg'

/**
 * The track loaded, playing or paused, as a compact group in the page
 * header: the track (a link to Music), play or pause, and the volume. Not on
 * a phone, nor on the Music page, which shows the player in full.
 */
export function MusicNowPlayingControl() {
  const { t } = useTranslation('music')
  const player = useServerAudioPlayer()
  const { pathname } = useLocation()
  const { state, currentTrack } = player

  if (!currentTrack || isMusicPage(pathname)) return null

  return (
    <div
      role="group"
      aria-label={t('player.nowPlaying')}
      data-testid="header-music"
      data-state={state.isPlaying ? 'playing' : 'paused'}
      className="flex h-9 max-w-64 items-center gap-0.5 rounded-lg bg-field pr-0.5 max-md:hidden"
    >
      <MusicTrackLink
        track={currentTrack}
        isPlaying={state.isPlaying}
        compact
        className="flex-1 self-stretch"
        testId="header-music-track"
      />
      <MusicToggleButton
        player={player}
        className={ICON_BUTTON}
        testId="header-music-play-pause"
      />
      <MusicVolumePopover
        player={player}
        opens="down"
        className={ICON_BUTTON}
        testId="header-music-volume"
      />
    </div>
  )
}
