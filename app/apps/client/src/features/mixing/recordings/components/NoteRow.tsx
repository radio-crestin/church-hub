import { Flag, Pencil, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import type { RecordingNote, RecordingTrack } from '../types'
import { noteFacts } from '../utils/noteFacts'

interface NoteRowProps {
  note: RecordingNote
  tracks: RecordingTrack[]
  canEdit: boolean
  editing: boolean
  onEditing: (on: boolean) => void
  onSeek: (ms: number) => void
  onSave: (text: string) => void
  onDelete: () => void
}

/** One note, or a marker put in Changes while it recorded, with its name: its time (click to go there), its track, who wrote it and the text, edited and deleted in place. */
export function NoteRow({
  note,
  tracks,
  canEdit,
  editing,
  onEditing,
  onSeek,
  onSave,
  onDelete,
}: NoteRowProps) {
  const { t } = useTranslation('mixing')
  const { atMs, marker, text } = note
  const { time, track, author } = noteFacts(note, tracks, t)
  const save = (typed: string) => {
    const clean = typed.trim()
    // Only a marker may have no note: its name is still there.
    if (clean !== text && (clean || marker)) onSave(clean)
    onEditing(false)
  }
  return (
    <li
      data-testid={`mixing-recordings-note-${note.id}`}
      className="flex flex-col gap-1 text-sm"
    >
      <div className="flex min-h-8 items-center gap-2 text-xs text-fg-hint">
        {atMs === null ? (
          <span className="shrink-0">{time}</span>
        ) : (
          <button
            type="button"
            onClick={() => onSeek(atMs)}
            aria-label={t('recordings.notes.goTo', { time })}
            data-tooltip={t('recordings.notes.goTo', { time })}
            className="shrink-0 rounded text-fg-label tabular-nums underline underline-offset-2 hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:min-h-11"
          >
            {time}
          </button>
        )}
        <span className="min-w-0 flex-1 truncate">
          {track} · {author}
        </span>
        {canEdit && !editing && (
          <span className="flex shrink-0">
            <HeaderIconButton
              label={t('recordings.notes.edit')}
              onClick={() => onEditing(true)}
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
      </div>
      {marker && (
        <span className="flex min-w-0 items-center gap-1.5 text-fg">
          <Flag
            aria-hidden="true"
            strokeWidth={1.5}
            className="h-4 w-4 shrink-0 text-fg-label"
          />
          <span className="min-w-0 break-words">
            {marker.name || t('changes.marker')}
          </span>
        </span>
      )}
      {editing ? (
        <input
          autoFocus
          defaultValue={text}
          aria-label={t('recordings.notes.edit')}
          onBlur={(e) => save(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save(e.currentTarget.value)
          }}
          className="h-9 w-full min-w-0 rounded-[10px] bg-field px-3 text-sm text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus max-md:h-11 max-md:text-base"
        />
      ) : (
        text && <p className="break-words text-fg-body">{text}</p>
      )}
    </li>
  )
}
