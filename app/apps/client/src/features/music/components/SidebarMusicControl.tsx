import { Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { MusicToggleButton } from './MusicToggleButton'
import { MusicTrackLink } from './MusicTrackLink'
import { MusicVolumePopover } from './MusicVolumePopover'
import { SkipButton } from './SkipButton'
import { useServerAudioPlayer } from '../hooks'

const ICON_BUTTON = 'h-7 w-7 shrink-0 text-fg max-md:h-9 max-md:w-9'

/**
 * The track loaded on the church computer, playing or paused, as the
 * sidebar's own section, with no heading: the track's title (a link to
 * Music), then previous, play or pause, next, stop and the volume. The
 * controls keep their row and size whatever the title; where the section is
 * too narrow for both on one row, the title goes above them (a container
 * query, so a narrow sidebar does it too).
 * Collapsed to icons, play or pause (named after the track) and the volume.
 */
export function SidebarMusicControl({ isCollapsed }: { isCollapsed: boolean }) {
  const { t } = useTranslation('music')
  const player = useServerAudioPlayer()
  const { state, currentTrack } = player

  if (!currentTrack) return null

  const hiddenWhenCollapsed = isCollapsed ? 'md:hidden' : ''

  return (
    <section
      aria-label={t('title')}
      data-testid="sidebar-music-section"
      className="@container shrink-0 border-t border-line p-2"
    >
      <div
        role="group"
        aria-label={t('player.nowPlaying')}
        data-testid="sidebar-music"
        data-state={state.isPlaying ? 'playing' : 'paused'}
        className="flex flex-col @[18rem]:flex-row @[18rem]:items-center"
      >
        <MusicTrackLink
          track={currentTrack}
          isPlaying={state.isPlaying}
          compact
          className={`h-9 max-md:h-11 @[18rem]:flex-1 ${hiddenWhenCollapsed}`}
          testId="sidebar-music-track"
        />
        <div
          data-testid="sidebar-music-controls"
          className={`flex h-9 shrink-0 items-center gap-1 pl-1 max-md:h-11 ${
            isCollapsed ? 'md:justify-center md:pl-0' : ''
          }`}
        >
          <SkipButton
            to="previous"
            onSkip={player.previous}
            disabled={!player.canPlayPrevious}
            className={`${ICON_BUTTON} ${hiddenWhenCollapsed}`}
            testId="sidebar-music-previous"
          />
          <MusicToggleButton
            player={player}
            className={ICON_BUTTON}
            testId="sidebar-music-play-pause"
          />
          <SkipButton
            to="next"
            onSkip={player.next}
            disabled={!player.canPlayNext}
            className={`${ICON_BUTTON} ${hiddenWhenCollapsed}`}
            testId="sidebar-music-next"
          />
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
          <MusicVolumePopover
            player={player}
            className={ICON_BUTTON}
            testId="sidebar-music-volume"
          />
        </div>
      </div>
    </section>
  )
}
