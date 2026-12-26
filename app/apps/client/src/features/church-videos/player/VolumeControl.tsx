import { Volume2, VolumeX } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { PlayerButton } from './PlayerButton'

interface VolumeControlProps {
  muted: boolean
  volume: number
  onMutedChange: (muted: boolean) => void
  onVolumeChange: (volume: number) => void
}

/** Sound on and off; with a mouse, how loud too (a phone has its own keys). */
export function VolumeControl({
  muted,
  volume,
  onMutedChange,
  onVolumeChange,
}: VolumeControlProps) {
  const { t } = useTranslation('videos')
  const shown = muted ? 0 : volume

  return (
    <div className="flex items-center">
      <PlayerButton
        icon={muted ? VolumeX : Volume2}
        label={t(muted ? 'player.unmute' : 'player.mute')}
        onClick={() => onMutedChange(!muted)}
        testId="player-mute"
      />
      <div className="relative mx-1 hidden h-9 w-16 items-center sm:flex touch:hidden">
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={shown}
          aria-label={t('player.volume')}
          onChange={(event) =>
            onVolumeChange(event.currentTarget.valueAsNumber)
          }
          className="peer absolute inset-0 m-0 h-full w-full cursor-pointer opacity-0"
        />
        <div className="pointer-events-none h-1 w-full rounded-full bg-white/30 peer-focus-visible:ring-2 peer-focus-visible:ring-white">
          <div
            className="h-full rounded-full bg-white"
            style={{ width: `${shown * 100}%` }}
          />
        </div>
      </div>
    </div>
  )
}
