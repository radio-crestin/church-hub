import { AlertTriangle } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SongShowDeck } from '~/features/song-music/components/SongShowDeck'
import { useIsPhone } from '~/hooks/useIsPhone'
import { SwitchRow } from '~/ui/switch/SwitchRow'
import { MusicSection } from './MusicSection'
import { NowPlaying } from './NowPlaying'
import { PlayerControls } from './PlayerControls'
import { ProgressBar } from './ProgressBar'
import { VolumeSlider } from './VolumeSlider'
import type { ServerAudioPlayer } from '../hooks'

/**
 * What is playing and its controls. Pinned on a phone, it drops its title row
 * and progress bar once the page scrolls, leaving the track and its buttons.
 */
export function PlayerDeck({ player }: { player: ServerAudioPlayer }) {
  const { t } = useTranslation('music')
  const { state, currentTrack } = player
  const isPhone = useIsPhone()
  const volume = (
    <VolumeSlider
      volume={state.volume / 100}
      isMuted={state.isMuted}
      onVolumeChange={player.setVolume}
      onToggleMute={player.toggleMute}
      touch={isPhone}
    />
  )

  return (
    <MusicSection
      title={t(state.isStopping ? 'player.stopping' : 'player.nowPlaying')}
      actions={isPhone ? undefined : volume}
      className="flex-shrink-0 group-data-[stuck=true]/pinned:py-2"
      headerClassName="group-data-[stuck=true]/pinned:hidden"
      testId="music-now-playing"
    >
      {state.error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg bg-field p-2.5 text-sm text-fg"
        >
          <AlertTriangle
            className="h-4 w-4 mt-0.5 shrink-0 text-danger"
            strokeWidth={1.5}
          />
          <span>{t('player.playFailed')}</span>
        </div>
      )}
      <div className="space-y-3 group-data-[stuck=true]/pinned:flex group-data-[stuck=true]/pinned:items-center group-data-[stuck=true]/pinned:gap-2 group-data-[stuck=true]/pinned:space-y-0">
        <div className="min-w-0 group-data-[stuck=true]/pinned:flex-1">
          <NowPlaying currentTrack={currentTrack} isPlaying={state.isPlaying} />
        </div>

        <div className="group-data-[stuck=true]/pinned:hidden">
          <ProgressBar
            currentTime={state.currentTime}
            duration={state.duration}
            onSeek={player.seek}
          />
        </div>

        <div className="flex justify-center shrink-0">
          <PlayerControls
            isPlaying={state.isPlaying}
            isPreparing={state.isPreparing}
            canPlayPrevious={player.canPlayPrevious}
            canPlayNext={player.canPlayNext}
            onPlayPause={player.togglePlayPause}
            onPrevious={player.previous}
            onNext={player.next}
            onStop={player.currentTrack ? player.stop : undefined}
            loop={{ isOn: state.loop, onToggle: player.toggleLoop }}
          />
        </div>
      </div>
      {isPhone && (
        <div className="group-data-[stuck=true]/pinned:hidden">{volume}</div>
      )}
      {currentTrack?.format === 'midi' && currentTrack.song && (
        <div className="mt-1 border-t border-line pt-1 group-data-[stuck=true]/pinned:hidden">
          <SwitchRow
            label={t('songs.repeatVerses')}
            description={t('songs.repeatVersesHint')}
            checked={state.repeatVerses}
            onCheckedChange={player.setRepeatVerses}
            testId="music-repeat-verses"
          />
        </div>
      )}
      <div className="mt-1 border-t border-line pt-3 empty:hidden group-data-[stuck=true]/pinned:hidden">
        <SongShowDeck hasSong={!!currentTrack?.song} withSlide={!isPhone} />
      </div>
    </MusicSection>
  )
}
