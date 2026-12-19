import { useTranslation } from 'react-i18next'

import { DeskStrip } from './DeskStrip'
import { FollowChip } from './FollowChip'
import { InsertDots } from './InsertDots'
import type { ChannelStatus, Follow, Strip } from '../types'

interface BroadcastStripProps {
  index: number
  channel: Strip
  /** How it runs now; none while the mix is stopped. */
  live: ChannelStatus | undefined
  selected: boolean
  soloed: boolean
  disabled: boolean
  /** Solo needs the mix running. */
  canSolo: boolean
  onSelect: () => void
  onWrite: (
    input: { faderDb?: number; pan?: number; follow?: Follow },
    key: string,
    end?: boolean,
  ) => void
  onSolo: () => void
}

/**
 * A channel of the broadcast mix: its USB input, whether the console has it open and it is on air (follow: by the
 * console, always on, always off), its inserts, meter after the fader, fader, pan and solo.
 */
export function BroadcastStrip({
  index,
  channel,
  live,
  selected,
  soloed,
  disabled,
  canSolo,
  onSelect,
  onWrite,
  onSolo,
}: BroadcastStripProps) {
  const { t } = useTranslation('mixing')
  const testId = `broadcast-strip-${index}`
  return (
    <DeskStrip
      name={channel.name}
      detail={t('broadcast.strip.source', { input: channel.source })}
      selected={selected}
      onSelect={onSelect}
      meterId={`broadcast:ch:${index}:out`}
      faderDb={channel.strip.faderDb}
      onFader={(faderDb, end) => onWrite({ faderDb }, 'fader', end)}
      pan={channel.strip.pan}
      onPan={(pan, end) => onWrite({ pan }, 'pan', end)}
      soloed={soloed}
      onSolo={onSolo}
      disabled={disabled}
      canSolo={canSolo}
      testId={testId}
    >
      <FollowChip
        follow={channel.follow}
        live={live}
        name={channel.name}
        disabled={disabled}
        onChange={(follow) => onWrite({ follow }, 'follow')}
        testId={`broadcast-follow-${index}`}
        dotTestId={`broadcast-console-${index}`}
      />
      <InsertDots inserts={channel.inserts} />
    </DeskStrip>
  )
}
