import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { planText } from '../../utils/planText'
import type { AiMixingRecording } from '../types'
import { formatBytes } from '../utils/formatBytes'
import { formatDateTime } from '../utils/formatDateTime'
import { formatDuration } from '../utils/formatDuration'

interface AiMixingRecordingRowProps {
  recording: AiMixingRecording
  selected: boolean
  onSelect: (selected: boolean) => void
}

/**
 * One of AI Mixing's recordings to bring: its name, date, length, tracks and
 * size, what it lacks, and why it can't be chosen when it can't.
 */
export function AiMixingRecordingRow({
  recording,
  selected,
  onSelect,
}: AiMixingRecordingRowProps) {
  const { t, i18n } = useTranslation('mixing')
  const id = useId()
  const { state } = recording
  const lacks = [
    ...(recording.noSound ? [planText(recording.noSound, t)] : []),
    ...(state === 'new' && recording.interrupted
      ? [t('recordings.aiMixing.interrupted')]
      : []),
    ...(state === 'new'
      ? recording.missing.map((text) => planText(text, t))
      : []),
  ]
  const facts = [
    formatDateTime(recording.createdAt, i18n.language),
    ...(state === 'silent'
      ? []
      : [
          formatDuration(recording.durationMs),
          t('recordings.row.tracks', { count: recording.tracks }),
          ...(recording.notes > 0
            ? [t('recordings.row.notes', { count: recording.notes })]
            : []),
          formatBytes(recording.bytes, i18n.language),
        ]),
  ]
  return (
    <li
      data-testid={`mixing-recordings-ai-mixing-row-${recording.id}`}
      className="border-b border-line last:border-b-0"
    >
      <label
        htmlFor={id}
        className={`flex min-h-12 items-start gap-3 px-3 py-2 max-md:min-h-14 ${
          state === 'new' ? 'cursor-pointer hover:bg-hover' : ''
        }`}
      >
        <input
          id={id}
          type="checkbox"
          checked={selected}
          disabled={state !== 'new'}
          onChange={(event) => onSelect(event.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 rounded accent-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-baseline gap-2">
            <span
              className={`min-w-0 flex-1 truncate text-sm ${state === 'new' ? 'text-fg' : 'text-fg-hint'}`}
            >
              {recording.name}
            </span>
            {state !== 'new' && (
              <span className="shrink-0 text-xs text-fg-label">
                {t(`recordings.aiMixing.state.${state}`)}
              </span>
            )}
          </span>
          <span className="text-xs text-fg-hint tabular-nums">
            {facts.join(' · ')}
          </span>
          {(state === 'new' || recording.noSound) &&
            lacks.map((line) => (
              <span key={line} className="text-xs text-warning">
                {line}
              </span>
            ))}
        </span>
      </label>
    </li>
  )
}
