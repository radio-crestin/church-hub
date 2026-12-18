import { useTranslation } from 'react-i18next'

import { NoteAddField } from './NoteAddField'
import { NoteRow } from './NoteRow'
import { ToolError } from './ToolError'
import { useRecordingAction } from '../hooks/useRecordingAction'
import type { Recording } from '../types'

interface NotesListProps {
  recording: Recording
  canEdit: boolean
  onSeek: (ms: number) => void
  /** Where a new note goes: the playhead. */
  positionAt: (now: number) => number
}

/** The recording's notes in time order (the whole-take ones first), and a field to add one at the playhead. */
export function NotesList({
  recording,
  canEdit,
  onSeek,
  positionAt,
}: NotesListProps) {
  const { t } = useTranslation('mixing')
  const update = useRecordingAction<object>('recording_note_update')
  const remove = useRecordingAction<object>('recording_note_delete')
  const names = new Map(recording.tracks.map((tr) => [tr.index, tr.name]))
  const notes = [...recording.notes].sort(
    (a, b) => (a.atMs ?? -1) - (b.atMs ?? -1),
  )
  return (
    <section
      aria-label={t('recordings.notes.title')}
      className="flex max-h-64 shrink-0 flex-col gap-2 overflow-y-auto border-t border-line py-3 scrollbar-thin"
    >
      <h4 className="px-3 text-sm font-medium text-fg">
        {t('recordings.notes.title')}
      </h4>
      {notes.length === 0 ? (
        <p className="px-3 text-sm text-fg-hint">
          {t('recordings.notes.empty')}
        </p>
      ) : (
        <ul data-testid="mixing-recordings-notes" className="flex flex-col">
          {notes.map((note) => (
            <NoteRow
              key={note.id}
              note={note}
              trackName={
                note.track === null
                  ? null
                  : `${note.track} · ${names.get(note.track) ?? ''}`
              }
              canEdit={canEdit}
              onSeek={onSeek}
              onSave={(text) =>
                update.mutate({
                  recordingId: recording.id,
                  noteId: note.id,
                  text,
                  by: 'user',
                })
              }
              onDelete={() =>
                remove.mutate({ recordingId: recording.id, noteId: note.id })
              }
            />
          ))}
        </ul>
      )}
      <div className="px-3">
        <ToolError error={update.error ?? remove.error} />
        {canEdit && (
          <NoteAddField
            recordingId={recording.id}
            atMs={() => positionAt(performance.now())}
            testId="mixing-recordings-player-note"
          />
        )}
      </div>
    </section>
  )
}
