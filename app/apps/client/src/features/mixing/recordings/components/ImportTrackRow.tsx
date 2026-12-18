import { useTranslation } from 'react-i18next'

import { planText } from '../../utils/planText'
import type { ImportTrackPlan } from '../types'

export interface ImportTrackChoice {
  channel: number | null
  include: boolean
}

interface ImportTrackRowProps {
  track: ImportTrackPlan
  choice: ImportTrackChoice
  channels: { value: number; label: string }[]
  onChange: (choice: ImportTrackChoice) => void
}

/** One track of the session: include it, the channel it plays into, and why that channel was proposed. */
export function ImportTrackRow({
  track,
  choice,
  channels,
  onChange,
}: ImportTrackRowProps) {
  const { t } = useTranslation('mixing')
  return (
    <li className="flex min-h-11 items-start gap-3 px-3 py-2 text-sm">
      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={choice.include}
          aria-label={t('recordings.import.include', { name: track.name })}
          onChange={(e) => onChange({ ...choice, include: e.target.checked })}
          className="mt-1 h-4 w-4 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus"
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={choice.include ? 'text-fg-body' : 'text-fg-hint'}>
            {track.name}
            {track.input && (
              <span className="text-fg-hint"> · {track.input}</span>
            )}
          </span>
          <span className="text-xs text-fg-hint">
            {planText(track.reason, t)}
          </span>
        </span>
      </label>
      <select
        value={choice.channel ?? ''}
        disabled={!choice.include}
        aria-label={t('recordings.player.channelOf', { name: track.name })}
        onChange={(e) =>
          onChange({
            ...choice,
            channel: e.target.value ? Number(e.target.value) : null,
          })
        }
        className="h-8 w-32 shrink-0 rounded-lg bg-field px-2 text-sm text-fg-body focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus disabled:text-fg-hint max-md:h-11 max-md:w-28 max-md:text-base"
      >
        <option value="">{t('recordings.import.noChannel')}</option>
        {channels.map((channel) => (
          <option key={channel.value} value={channel.value}>
            {channel.label}
          </option>
        ))}
      </select>
    </li>
  )
}
