import { useState } from 'react'

import type { NoteActions } from './useNoteActions'
import { NotesPopover } from '../components/NotesPopover'
import type { Recording, RecordingNote } from '../types'

interface NoteDotsOptions {
  recording: Recording
  actions: NoteActions
  canEdit: boolean
  onSeek: (ms: number) => void
}

/** The notes whose dot was pressed, open in a popover under it; pressed again, it closes. */
export function useNoteDots({
  recording,
  actions,
  canEdit,
  onSeek,
}: NoteDotsOptions) {
  const [open, setOpen] = useState<{ ids: string[]; dot: HTMLElement } | null>(
    null,
  )
  const notes = recording.notes.filter(({ id }) => open?.ids.includes(id))
  const isOpen = (dot: RecordingNote[]) =>
    dot.some(({ id }) => open?.ids.includes(id))
  const toggle = (of: RecordingNote[], dot: HTMLElement) =>
    setOpen(isOpen(of) ? null : { ids: of.map(({ id }) => id), dot })

  const element = open && notes.length > 0 && (
    <NotesPopover
      key={open.ids.join()}
      notes={notes}
      tracks={recording.tracks}
      dot={open.dot}
      actions={actions}
      canEdit={canEdit}
      onSeek={onSeek}
      onClose={() => setOpen(null)}
    />
  )
  return { tracks: recording.tracks, isOpen, toggle, element }
}

export type NoteDots = ReturnType<typeof useNoteDots>
