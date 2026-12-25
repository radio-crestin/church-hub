import { useTranslation } from 'react-i18next'

import { usePlayingTime } from '../hooks'

interface MusicBarProgressLineProps {
  duration: number
}

/**
 * How far the track is, as a hairline along the top of the phone's music bar.
 * It jumps with each update the player sends, never sliding, so it has no
 * motion to reduce.
 */
export function MusicBarProgressLine({ duration }: MusicBarProgressLineProps) {
  const { t } = useTranslation('music')
  const currentTime = usePlayingTime()
  const played = duration > 0 ? Math.min(currentTime / duration, 1) : 0

  return (
    <div
      role="progressbar"
      aria-label={t('player.position')}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(currentTime)}
      data-testid="music-bar-progress"
      className="absolute inset-x-0 top-0 h-0.5 bg-line"
    >
      <div
        className="h-full bg-fg-label"
        style={{ width: `${played * 100}%` }}
      />
    </div>
  )
}
