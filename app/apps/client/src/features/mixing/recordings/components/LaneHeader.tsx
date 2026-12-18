import { useTranslation } from 'react-i18next'

import { Tooltip } from '~/ui/tooltip'
import { LaneToggle } from './LaneToggle'
import { useInfo } from '../../hooks/useInfoLine'
import type { LaneSettings, RecordingTrack } from '../types'

interface LaneHeaderProps {
  track: RecordingTrack
  lane: LaneSettings
  channels: { value: number; label: string }[]
  onChange: (change: Partial<LaneSettings>) => void
  dimmed: boolean
}

/**
 * A lane's header: its number, name, the channel it plays into (a select to
 * map it elsewhere), and M and S. On a phone only the number and M/S.
 */
export function LaneHeader({
  track,
  lane,
  channels,
  onChange,
  dimmed,
}: LaneHeaderProps) {
  const { t } = useTranslation('mixing')
  const channelInfo = useInfo(
    t('recordings.info.channel', { name: track.name }),
  )
  return (
    <div
      data-testid={`mixing-recordings-lane-${track.index}`}
      className="flex h-12 items-center gap-2 border-b border-line pl-3 pr-2 max-md:h-14 max-md:gap-1 max-md:pl-2 max-md:pr-1"
    >
      <span className="w-5 shrink-0 text-xs text-fg-hint tabular-nums">
        {track.index}
      </span>
      <Tooltip content={track.name} className="min-w-0 flex-1 max-md:hidden">
        <span
          className={`block truncate text-sm ${dimmed ? 'text-fg-hint' : 'text-fg-body'}`}
        >
          {track.name}
        </span>
      </Tooltip>
      <select
        aria-label={t('recordings.player.channelOf', { name: track.name })}
        value={lane.channel}
        {...channelInfo}
        onChange={(e) => onChange({ channel: Number(e.target.value) })}
        className="h-7 w-24 shrink-0 rounded-md bg-field px-1.5 text-xs text-fg-label tabular-nums focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus max-md:hidden"
      >
        {channels.map((channel) => (
          <option key={channel.value} value={channel.value}>
            {channel.label}
          </option>
        ))}
      </select>
      <span className="flex-1 md:hidden" />
      <LaneToggle
        letter="M"
        label={t('recordings.player.mute', { name: track.name })}
        info={t('recordings.info.mute', { name: track.name })}
        pressed={lane.mute}
        onToggle={() => onChange({ mute: !lane.mute })}
        testId={`mixing-recordings-mute-${track.index}`}
      />
      <LaneToggle
        letter="S"
        label={t('recordings.player.solo', { name: track.name })}
        info={t('recordings.info.solo', { name: track.name })}
        pressed={lane.solo}
        onToggle={() => onChange({ solo: !lane.solo })}
        testId={`mixing-recordings-solo-${track.index}`}
      />
    </div>
  )
}
