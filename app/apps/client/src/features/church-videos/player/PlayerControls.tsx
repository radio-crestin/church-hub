import {
  Captions,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useIsFullscreen } from '~/features/shared-screens/viewer/useIsFullscreen'
import { LiveButton } from './LiveButton'
import { PlayerButton } from './PlayerButton'
import { SeekBar } from './SeekBar'
import type { Playback } from './usePlayback'
import { VolumeControl } from './VolumeControl'
import { formatClock } from '../utils/videoTimes'

/** What the controls and the keys do. */
export interface PlayerActions {
  togglePlay: () => void
  seek: (time: number) => void
  goLive: () => void
  setMuted: (muted: boolean) => void
  setVolume: (volume: number) => void
  toggleCaptions: () => void
  toggleFullscreen: () => void
}

interface PlayerControlsProps {
  playback: Playback
  isLive: boolean
  /** Null: the video has no subtitles. */
  captionsOn: boolean | null
  offersFullscreen: boolean
  actions: PlayerActions
}

/** So near the livestream's end the video plays "now" (its segments are 4 s). */
const LIVE_EDGE_SECONDS = 25

export function PlayerControls({
  playback,
  isLive,
  captionsOn,
  offersFullscreen,
  actions,
}: PlayerControlsProps) {
  const { t } = useTranslation('videos')
  const isFullscreen = useIsFullscreen()
  const { playing, ended, time, end } = playback
  const [playIcon, playLabel] = ended
    ? ([RotateCcw, 'player.again'] as const)
    : playing
      ? ([Pause, 'player.pause'] as const)
      : ([Play, 'player.play'] as const)

  return (
    <div
      data-tooltip-side="top"
      className="bg-black/55 px-3 pb-1.5 pt-1 sm:px-4"
    >
      <SeekBar time={time} end={end} onSeek={actions.seek} />
      <div className="flex items-center gap-1">
        <PlayerButton
          icon={playIcon}
          label={t(playLabel)}
          onClick={actions.togglePlay}
          filled={!ended}
          testId="player-play"
        />
        <VolumeControl
          muted={playback.muted}
          volume={playback.volume}
          onMutedChange={actions.setMuted}
          onVolumeChange={actions.setVolume}
        />
        {isLive && (
          <LiveButton
            atLive={end - time < LIVE_EDGE_SECONDS}
            onGoLive={actions.goLive}
          />
        )}
        <span
          className="ml-1 truncate text-xs font-medium tabular-nums text-white"
          data-testid="player-time"
        >
          {isLive
            ? formatClock(time)
            : `${formatClock(time)} / ${formatClock(end)}`}
        </span>
        <div className="ml-auto flex items-center">
          {captionsOn !== null && (
            <PlayerButton
              icon={Captions}
              label={t('player.captions')}
              pressed={captionsOn}
              onClick={actions.toggleCaptions}
              testId="player-captions"
            />
          )}
          {offersFullscreen && (
            <PlayerButton
              icon={isFullscreen ? Minimize : Maximize}
              label={t(
                isFullscreen ? 'player.exitFullscreen' : 'player.fullscreen',
              )}
              onClick={actions.toggleFullscreen}
              testId="player-fullscreen"
            />
          )}
        </div>
      </div>
    </div>
  )
}
