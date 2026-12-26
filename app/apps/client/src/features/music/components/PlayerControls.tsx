import { Loader2, Pause, Play, Repeat, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { SkipButton } from './SkipButton'

interface PlayerControlsProps {
  isPlaying: boolean
  /** The track's sound is being made ready; it starts by itself. */
  isPreparing: boolean
  canPlayPrevious: boolean
  canPlayNext: boolean
  onPlayPause: () => void
  onPrevious: () => void
  onNext: () => void
  /** Stop, where there is room for it; none without a track to stop. */
  onStop?: () => void
  /** The repeat toggle, where there is room for it. */
  loop?: { isOn: boolean; onToggle: () => void }
  /** 44px buttons, for a thumb on a phone. */
  touch?: boolean
}

export function PlayerControls({
  isPlaying,
  isPreparing,
  canPlayPrevious,
  canPlayNext,
  onPlayPause,
  onPrevious,
  onNext,
  onStop,
  loop,
  touch = false,
}: PlayerControlsProps) {
  const { t } = useTranslation('music')
  const skipSize = touch ? 'h-11 w-11' : 'h-8 w-8'
  const playSize = touch ? 'h-11 w-11' : 'h-10 w-10'

  return (
    <div className="flex items-center justify-center gap-2">
      <SkipButton
        to="previous"
        className={skipSize}
        onSkip={onPrevious}
        disabled={!canPlayPrevious}
        testId="music-previous"
      />

      <Button
        size="icon"
        className={`${playSize} rounded-full`}
        onClick={onPlayPause}
        disabled={isPreparing}
        aria-label={
          isPreparing
            ? t('player.preparing')
            : isPlaying
              ? t('player.pause')
              : t('player.play')
        }
        data-testid="music-play-pause"
      >
        {isPreparing ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : isPlaying ? (
          <Pause className="h-5 w-5" />
        ) : (
          <Play className="h-5 w-5 ml-0.5" />
        )}
      </Button>

      <SkipButton
        to="next"
        className={skipSize}
        onSkip={onNext}
        disabled={!canPlayNext}
        testId="music-next"
      />
      {onStop && (
        <Button
          variant="ghost"
          size="icon"
          className={`${skipSize} group-data-[stuck=true]/pinned:hidden`}
          onClick={onStop}
          aria-label={t('player.stop')}
          data-testid="music-stop"
        >
          <Square className="h-4 w-4" strokeWidth={1.5} />
        </Button>
      )}
      {loop && (
        <Button
          variant="ghost"
          size="icon"
          className={`${skipSize} ${loop.isOn ? 'bg-selected text-primary hover:text-primary' : ''}`}
          onClick={loop.onToggle}
          aria-pressed={loop.isOn}
          aria-label={t('player.loop')}
          data-testid="music-loop"
        >
          <Repeat className="h-4 w-4" strokeWidth={1.5} />
        </Button>
      )}
    </div>
  )
}
