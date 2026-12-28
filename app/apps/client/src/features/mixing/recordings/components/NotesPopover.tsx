import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { NoteRow } from './NoteRow'
import { TimelinePopover } from './TimelinePopover'
import type { NoteActions } from '../hooks/useNoteActions'
import type { RecordingNote, RecordingTrack } from '../types'

interface NotesPopoverProps {
  notes: RecordingNote[]
  tracks: RecordingTrack[]
  /** The pressed dot: the notes open under it. */
  dot: HTMLElement
  actions: NoteActions
  canEdit: boolean
  onSeek: (ms: number) => void
  onClose: () => void
}

/** The notes of a dot, each changed and deleted in place. Escape leaves the text being changed as it was, then closes. */
export function NotesPopover({
  notes,
  tracks,
  dot,
  actions,
  canEdit,
  onSeek,
  onClose,
}: NotesPopoverProps) {
  const { t } = useTranslation('mixing')
  const panel = useRef<HTMLDivElement>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [point] = useState(() => {
    const { left, bottom } = dot.getBoundingClientRect()
    return { x: left - 12, y: bottom + 8 }
  })

  // The keys go to the notes as they open, and back to them once a text is changed.
  useLayoutEffect(() => {
    if (editing === null) panel.current?.focus()
  }, [editing])

  const onEscape = () => {
    if (editing !== null) return setEditing(null)
    onClose()
    dot.focus()
  }
  const onPressOutside = (event: PointerEvent) => {
    // A text being changed is kept: its field saves as it loses the keys.
    if (editing !== null) (document.activeElement as HTMLElement | null)?.blur()
    // A dot opens or closes its own.
    if (!(event.target as Element).closest('[data-note-dot]')) onClose()
  }

  return (
    <TimelinePopover
      panel={panel}
      point={point}
      label={t('recordings.notes.title')}
      testId="mixing-recordings-notes"
      onEscape={onEscape}
      onPressOutside={onPressOutside}
    >
      <ul className="flex flex-col gap-3">
        {notes.map((note) => (
          <NoteRow
            key={note.id}
            note={note}
            tracks={tracks}
            canEdit={canEdit}
            editing={editing === note.id}
            onEditing={(on) => setEditing(on ? note.id : null)}
            onSeek={onSeek}
            onSave={(text) => actions.save(note.id, text)}
            onDelete={() => actions.remove(note.id)}
          />
        ))}
      </ul>
    </TimelinePopover>
  )
}
