import { MessageSquare } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { RecordingRowStatus } from './RecordingRowStatus'
import type { Recording } from '../types'
import { formatDateTime } from '../utils/formatDateTime'
import { formatDuration } from '../utils/formatDuration'
import { listenTargetLabel } from '../utils/listenTargetLabel'
import { recordingName } from '../utils/recordingName'

interface RecordingRowProps {
  recording: Recording
  selected: boolean
  onSelect: () => void
  /** In place of the row's text while renaming. */
  renaming?: ReactNode
  menu?: ReactNode
}

/** One recording in the list: its name and status, then the date, length, tracks and notes. */
export function RecordingRow({
  recording,
  selected,
  onSelect,
  renaming,
  menu,
}: RecordingRowProps) {
  const { t, i18n } = useTranslation('mixing')
  const notes = recording.notes.length
  return (
    <li
      data-testid={`mixing-recordings-row-${recording.id}`}
      data-selected={selected}
      className={`group flex min-h-12 items-center gap-1 rounded-lg pr-1 max-md:min-h-14 ${
        selected ? 'bg-selected' : 'hover:bg-hover'
      }`}
    >
      {renaming ? (
        <div className="min-w-0 flex-1 py-1.5 pl-3">{renaming}</div>
      ) : (
        <button
          type="button"
          aria-pressed={selected}
          onClick={onSelect}
          className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 self-stretch rounded-lg py-1.5 pl-3 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
        >
          <span className="flex min-w-0 items-center gap-2">
            <span
              className={`min-w-0 truncate text-sm ${selected ? 'text-fg' : 'text-fg-body'}`}
            >
              {recordingName(recording, t)}
            </span>
            {/* A take in Church Hub's own name already says Listen: only a named one is tagged. */}
            {recording.listen?.named && (
              <span
                data-tooltip={t('recordings.row.listenHint', {
                  label: listenTargetLabel(recording.listen.target, t),
                })}
                className="shrink-0 rounded border border-line px-1.5 text-xs leading-5 text-fg-hint"
              >
                {t('recordings.row.listen')}
              </span>
            )}
            <RecordingRowStatus recording={recording} />
          </span>
          <span className="flex min-w-0 items-center gap-1.5 truncate text-xs text-fg-hint tabular-nums">
            <span>{formatDateTime(recording.createdAt, i18n.language)}</span>
            <span aria-hidden="true">·</span>
            <span>{formatDuration(recording.durationMs)}</span>
            <span aria-hidden="true">·</span>
            <span>
              {t('recordings.row.tracks', { count: recording.tracks.length })}
            </span>
            {notes > 0 && (
              <span
                className="inline-flex items-center gap-1"
                data-tooltip={t('recordings.row.notes', { count: notes })}
              >
                <span aria-hidden="true">·</span>
                <MessageSquare strokeWidth={2} className="h-3 w-3" />
                <span className="sr-only">
                  {t('recordings.row.notes', { count: notes })}
                </span>
                <span aria-hidden="true">{notes}</span>
              </span>
            )}
          </span>
        </button>
      )}
      {menu}
    </li>
  )
}
