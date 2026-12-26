import { Volume2, VolumeX } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { Slider } from '~/ui/slider'
import { useHeldVolume } from '../hooks/useHeldVolume'

interface VolumeSliderProps {
  volume: number
  isMuted: boolean
  onVolumeChange: (volume: number) => void
  onToggleMute: () => void
  /** For a thumb: as wide as its row, with a large handle, and in figures. */
  touch?: boolean
}

const percent = (volume: number) => `${Math.round(volume * 100)}%`

export function VolumeSlider({
  volume,
  isMuted,
  onVolumeChange,
  onToggleMute,
  touch = false,
}: VolumeSliderProps) {
  const { t } = useTranslation('music')
  const { shown, move, release } = useHeldVolume(
    isMuted ? 0 : volume,
    onVolumeChange,
  )

  const handleMove = ([next]: number[]) => {
    // Whoever turns the volume up wants to hear it.
    if (isMuted) onToggleMute()
    move(next)
  }

  return (
    <div
      className={`flex items-center ${
        touch ? 'w-full gap-2' : 'shrink-0 gap-1 sm:gap-2'
      }`}
    >
      <Button
        variant="ghost"
        size="icon"
        className={`shrink-0 ${touch ? 'h-11 w-11' : 'h-7 w-7 sm:h-8 sm:w-8'}`}
        onClick={onToggleMute}
        aria-label={isMuted ? t('player.unmute') : t('player.mute')}
      >
        {shown === 0 ? (
          <VolumeX
            className={touch ? 'h-5 w-5' : 'h-4 w-4'}
            strokeWidth={1.5}
          />
        ) : (
          <Volume2
            className={touch ? 'h-5 w-5' : 'h-4 w-4'}
            strokeWidth={1.5}
          />
        )}
      </Button>
      <Slider
        value={[shown]}
        min={0}
        max={1}
        step={0.01}
        onValueChange={handleMove}
        onValueCommit={([next]) => release(next)}
        showValue={touch}
        formatValue={percent}
        ariaValueText={percent(shown)}
        label={t('player.volume')}
        size={touch ? 'touch' : 'default'}
        className={touch ? 'min-w-0 flex-1' : 'w-24 sm:w-28 md:w-32'}
      />
    </div>
  )
}
