import { Pause, Play, Repeat, SkipBack, SkipForward } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'

interface PlayerControlsProps {
  isPlaying: boolean
  canPlayPrevious: boolean
  canPlayNext: boolean
  onPlayPause: () => void
  onPrevious: () => void
  onNext: () => void
  /** The repeat toggle, where there is room for it. */
  loop?: { isOn: boolean; onToggle: () => void }
  /** 44px buttons, for a thumb on a phone. */
  touch?: boolean
}

export function PlayerControls({
  isPlaying,
  canPlayPrevious,
  canPlayNext,
  onPlayPause,
  onPrevious,
  onNext,
  loop,
  touch = false,
}: PlayerControlsProps) {
  const { t } = useTranslation('music')
  const skipSize = touch ? 'h-11 w-11' : 'h-8 w-8'
  const playSize = touch ? 'h-11 w-11' : 'h-10 w-10'

  return (
    <div className="flex items-center justify-center gap-2">
      <Button
        variant="ghost"
        size="icon"
        className={skipSize}
        onClick={onPrevious}
        disabled={!canPlayPrevious}
        title={t('player.previous')}
        data-testid="music-previous"
      >
        <SkipBack className="h-4 w-4" strokeWidth={1.5} />
      </Button>

      <Button
        size="icon"
        className={`${playSize} rounded-full`}
        onClick={onPlayPause}
        title={isPlaying ? t('player.pause') : t('player.play')}
        data-testid="music-play-pause"
      >
        {isPlaying ? (
          <Pause className="h-5 w-5" />
        ) : (
          <Play className="h-5 w-5 ml-0.5" />
        )}
      </Button>

      <Button
        variant="ghost"
        size="icon"
        className={skipSize}
        onClick={onNext}
        disabled={!canPlayNext}
        title={t('player.next')}
        data-testid="music-next"
      >
        <SkipForward className="h-4 w-4" strokeWidth={1.5} />
      </Button>
      {loop && (
        <Button
          variant="ghost"
          size="icon"
          className={`${skipSize} ${loop.isOn ? 'bg-selected text-primary hover:text-primary' : ''}`}
          onClick={loop.onToggle}
          aria-pressed={loop.isOn}
          aria-label={t('player.loop')}
          title={t('player.loop')}
          data-testid="music-loop"
        >
          <Repeat className="h-4 w-4" strokeWidth={1.5} />
        </Button>
      )}
    </div>
  )
}
