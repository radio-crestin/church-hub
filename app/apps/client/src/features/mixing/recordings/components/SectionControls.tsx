import { Repeat, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import { useInfo } from '../../hooks/useInfoLine'
import type { Player } from '../hooks/usePlayer'
import { formatDuration } from '../utils/formatDuration'
import { loopFrom } from '../utils/loopFrom'

interface SectionControlsProps {
  player: Player
  /** How much time is on screen: how long a section set by the button is. */
  visibleMs: number
}

/**
 * Repeat, then the selected section's two ends and what clears it. With no
 * section, Repeat sets one from the playhead, whose ends are then dragged.
 */
export function SectionControls({ player, visibleMs }: SectionControlsProps) {
  const { t } = useTranslation('mixing')
  const { loop, loopOn } = player
  const info = useInfo(
    !loop
      ? t('recordings.info.loopBand')
      : loopOn
        ? t('recordings.info.loop')
        : t('recordings.info.loopOff'),
  )
  const onRepeat = () =>
    loop
      ? player.toggleLoop()
      : player.setLoop(
          loopFrom(
            player.positionAt(performance.now()),
            player.durationMs,
            visibleMs,
          ),
        )
  return (
    <>
      <HeaderIconButton
        label={t('recordings.player.loop')}
        tooltip={
          loop ? t('recordings.player.loop') : t('recordings.player.loopSet')
        }
        pressed={loopOn}
        onClick={onRepeat}
        {...info}
        data-testid="mixing-recordings-loop"
      >
        <Repeat strokeWidth={1.5} className="h-4 w-4" />
      </HeaderIconButton>
      {loop && (
        <span
          data-testid="mixing-recordings-section"
          className="flex items-center text-sm text-fg-label tabular-nums"
        >
          {formatDuration(loop.startMs)} – {formatDuration(loop.endMs)}
          <HeaderIconButton
            label={t('recordings.player.loopClear')}
            tooltip={t('recordings.player.loopClear')}
            onClick={() => player.setLoop(null)}
            data-testid="mixing-recordings-section-clear"
          >
            <X strokeWidth={1.5} className="h-4 w-4" />
          </HeaderIconButton>
        </span>
      )}
    </>
  )
}
