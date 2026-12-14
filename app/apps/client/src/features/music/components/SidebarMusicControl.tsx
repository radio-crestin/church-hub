import { Pause, Play, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { MusicTrackLink } from './MusicTrackLink'
import { SidebarMusicVolume } from './SidebarMusicVolume'
import { useServerAudioPlayer } from '../hooks'

const ICON_BUTTON = 'h-7 w-7 shrink-0 text-fg max-md:h-9 max-md:w-9'

/**
 * The track loaded on the church computer, playing or paused, in the
 * sidebar: its title (a link to Music), play or pause, stop and the volume.
 * Collapsed to icons, play or pause (named after the track) and the volume.
 */
export function SidebarMusicControl({ isCollapsed }: { isCollapsed: boolean }) {
  const { t } = useTranslation('music')
  const player = useServerAudioPlayer()
  const { state, currentTrack } = player

  if (!currentTrack) return null

  const title = currentTrack.title || currentTrack.filename
  const toggleLabel = state.isPlaying
    ? t('controls.pauseTrack', { title })
    : t('controls.playTrack', { title })
  const ToggleIcon = state.isPlaying ? Pause : Play
  const hiddenWhenCollapsed = isCollapsed ? 'md:hidden' : ''

  return (
    <div
      role="group"
      aria-label={t('player.nowPlaying')}
      data-testid="sidebar-music"
      data-state={state.isPlaying ? 'playing' : 'paused'}
      className={`flex h-9 items-center gap-1 max-md:h-11 ${isCollapsed ? 'md:justify-center' : ''}`}
    >
      <MusicTrackLink
        track={currentTrack}
        isPlaying={state.isPlaying}
        compact
        className={hiddenWhenCollapsed}
        testId="sidebar-music-track"
      />
      <Button
        variant="ghost"
        size="icon"
        className={ICON_BUTTON}
        onClick={player.togglePlayPause}
        aria-label={toggleLabel}
        title={toggleLabel}
        data-testid="sidebar-music-play-pause"
      >
        <ToggleIcon className="h-4 w-4" strokeWidth={1.5} />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className={`${ICON_BUTTON} ${hiddenWhenCollapsed}`}
        onClick={player.stop}
        aria-label={t('player.stop')}
        title={t('player.stop')}
        data-testid="sidebar-music-stop"
      >
        <Square className="h-3.5 w-3.5" strokeWidth={1.5} />
      </Button>
      <SidebarMusicVolume player={player} className={ICON_BUTTON} />
    </div>
  )
}
