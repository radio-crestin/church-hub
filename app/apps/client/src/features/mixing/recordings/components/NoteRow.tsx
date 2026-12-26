import { Flag, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import type { RecordingNote } from '../types'
import { formatDuration } from '../utils/formatDuration'

interface NoteRowProps {
  note: RecordingNote
  trackName: string | null
  canEdit: boolean
  onSeek: (ms: number) => void
  onSave: (text: string) => void
  onDelete: () => void
}

/** One note, or a marker put in Changes while it recorded, with its name: its time (click to go there), its track, who wrote it and the text, edited and deleted in place. */
export function NoteRow({
  note,
  trackName,
  canEdit,
  onSeek,
  onSave,
  onDelete,
}: NoteRowProps) {
  const { t } = useTranslation('mixing')
  const [editing, setEditing] = useState<string | null>(null)
  const author =
    note.by === 'agent'
      ? (note.agent ?? t('recordings.notes.byAgent'))
      : t(`recordings.notes.by.${note.by}`)
  const save = () => {
    const clean = editing?.trim()
    // Only a marker may have no note: its name is still there.
    if (clean === undefined || clean === note.text) return setEditing(null)
    if (clean || note.marker) onSave(clean)
    setEditing(null)
  }
  return (
    <li
      data-testid={`mixing-recordings-note-${note.id}`}
      className="flex min-h-10 items-center gap-3 px-3 py-1 text-sm max-md:min-h-11"
    >
      {note.atMs === null ? (
        <span className="w-24 shrink-0 text-xs leading-tight max-md:w-12 text-fg-hint">
          {t('recordings.notes.wholeTake')}
        </span>
      ) : (
        <button
          type="button"
          onClick={() => onSeek(note.atMs ?? 0)}
          aria-label={t('recordings.notes.goTo', {
            time: formatDuration(note.atMs),
          })}
          className="w-24 shrink-0 self-stretch max-md:w-12 rounded text-left text-fg-label tabular-nums hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:min-h-11"
        >
          {formatDuration(note.atMs)}
        </button>
      )}
      <span className="w-28 shrink-0 truncate text-xs text-fg-hint max-md:hidden">
        {trackName ?? t('recordings.notes.allTracks')}
      </span>
      {/* On a phone a marker's note goes under its name. */}
      <div className="flex min-w-0 flex-1 flex-col md:flex-row md:items-center md:gap-3">
        {note.marker && (
          <span className="flex min-w-0 items-center gap-1.5 text-fg md:max-w-[40%] md:shrink-0">
            <Flag
              aria-hidden="true"
              strokeWidth={1.5}
              className="h-4 w-4 shrink-0 text-fg-label"
            />
            <span className="truncate">
              {note.marker.name || t('changes.marker')}
            </span>
          </span>
        )}
        {editing !== null ? (
          <input
            autoFocus
            value={editing}
            aria-label={t('recordings.notes.edit')}
            onChange={(e) => setEditing(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => {
              if (e.key === 'Enter') save()
              if (e.key === 'Escape') setEditing(null)
            }}
            className="h-8 w-full min-w-0 rounded-lg md:flex-1 bg-field px-2 text-sm text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus max-md:h-11 max-md:text-base"
          />
        ) : (
          <span className="min-w-0 text-fg-body md:flex-1">{note.text}</span>
        )}
      </div>
      <span className="shrink-0 text-xs text-fg-hint max-sm:hidden">
        {author}
      </span>
      {canEdit && editing === null && (
        <span className="flex shrink-0">
          <HeaderIconButton
            label={t('recordings.notes.edit')}
            onClick={() => setEditing(note.text)}
          >
            <Pencil strokeWidth={1.75} className="h-3.5 w-3.5" />
          </HeaderIconButton>
          <HeaderIconButton
            label={t('recordings.notes.delete')}
            onClick={onDelete}
            data-testid={`mixing-recordings-note-delete-${note.id}`}
          >
            <Trash2 strokeWidth={1.75} className="h-3.5 w-3.5" />
          </HeaderIconButton>
        </span>
      )}
    </li>
  )
}
