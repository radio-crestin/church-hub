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

/**
 * The notes of a dot, each changed and deleted in place. A text being changed
 * is kept by Enter and by a press anywhere else; Escape leaves it as it was,
 * and the next one closes.
 */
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
  const [draft, setDraft] = useState<{ id: string; text: string } | null>(null)
  const isChanging = draft !== null
  const [point] = useState(() => {
    const { left, bottom } = dot.getBoundingClientRect()
    return { x: left - 12, y: bottom + 8 }
  })

  // The keys go to the notes as they open, and back to them once a text is changed.
  useLayoutEffect(() => {
    if (!isChanging) panel.current?.focus()
  }, [isChanging])

  const keepDraft = () => {
    if (!draft) return
    const note = notes.find(({ id }) => id === draft.id)
    const text = draft.text.trim()
    // Only a marker may have no note: its name is still there.
    if (note && text !== note.text && (text || note.marker)) {
      actions.save(note.id, text)
    }
    setDraft(null)
  }
  const onEscape = () => {
    if (draft) return setDraft(null)
    onClose()
    dot.focus()
  }
  const onPressOutside = (event: PointerEvent) => {
    keepDraft()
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
      <ul
        className="flex flex-col gap-3"
        // The field keeps the keys while a button is pressed: closing it then
        // would move the button from under the pointer.
        onMouseDown={(event) => {
          if ((event.target as Element).closest('button'))
            event.preventDefault()
        }}
      >
        {notes.map((note) => (
          <NoteRow
            key={note.id}
            note={note}
            tracks={tracks}
            canEdit={canEdit}
            draft={draft?.id === note.id ? draft.text : null}
            onDraft={(text) => {
              if (draft?.id !== note.id) keepDraft()
              setDraft({ id: note.id, text })
            }}
            onKeep={keepDraft}
            onSeek={onSeek}
            onDelete={() => {
              keepDraft()
              actions.remove(note.id)
            }}
          />
        ))}
      </ul>
    </TimelinePopover>
  )
}
