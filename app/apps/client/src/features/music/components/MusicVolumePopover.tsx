import { Volume2, VolumeX } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useAnchoredPopover } from '~/ui/popover'
import { VolumeSlider } from './VolumeSlider'
import type { ServerAudioPlayer } from '../hooks'

/** The popover's width, and the room kept between it and the button. */
const WIDTH = 224
const GAP = 8

interface MusicVolumePopoverProps {
  player: ServerAudioPlayer
  /** Above the button (the sidebar's foot) or below it (the page header). */
  opens: 'up' | 'down'
  className: string
  testId: string
}

/**
 * The music's volume from a small control: a speaker button that opens the
 * player's own mute button and slider in a popover, on hover (or focus, or a
 * tap on a touch screen), closing once the pointer leaves both.
 */
export function MusicVolumePopover({
  player,
  opens,
  className,
  testId,
}: MusicVolumePopoverProps) {
  const { t } = useTranslation('music')
  const { anchor, buttonRef, panelRef, buttonProps, panelProps } =
    useAnchoredPopover({ hover: true })
  const { volume, isMuted } = player.state
  const label = t('controls.volume')
  const Icon = isMuted || volume === 0 ? VolumeX : Volume2

  return (
    <>
      <Button
        ref={buttonRef}
        variant="ghost"
        size="icon"
        className={className}
        {...buttonProps}
        aria-label={label}
        aria-expanded={anchor !== null}
        title={label}
        data-testid={testId}
      >
        <Icon className="h-4 w-4" strokeWidth={1.5} />
      </Button>
      {anchor &&
        createPortal(
          <div
            ref={panelRef}
            {...panelProps}
            role="dialog"
            aria-label={label}
            data-testid={`${testId}-panel`}
            className="fixed z-50 rounded-[10px] border border-line bg-panel p-2 shadow-popover"
            style={{
              width: Math.min(WIDTH, window.innerWidth - GAP * 2),
              left: Math.max(
                GAP,
                Math.min(
                  opens === 'up' ? anchor.left : anchor.right - WIDTH,
                  window.innerWidth - WIDTH - GAP,
                ),
              ),
              ...(opens === 'up'
                ? { bottom: window.innerHeight - anchor.top + GAP }
                : { top: anchor.bottom + GAP }),
            }}
          >
            <VolumeSlider
              volume={volume / 100}
              isMuted={isMuted}
              onVolumeChange={player.setVolume}
              onToggleMute={player.toggleMute}
            />
          </div>,
          document.body,
        )}
    </>
  )
}
