import { useRecordingAction } from './useRecordingAction'

/** Changing and deleting a recording's notes; `error` is why the last one didn't work. */
export function useNoteActions(recordingId: string) {
  const update = useRecordingAction<object>('recording_note_update')
  const remove = useRecordingAction<object>('recording_note_delete')
  return {
    save: (noteId: string, text: string) =>
      update.mutate({ recordingId, noteId, text, by: 'user' }),
    remove: (noteId: string) => remove.mutate({ recordingId, noteId }),
    error: update.error ?? remove.error,
  }
}

export type NoteActions = ReturnType<typeof useNoteActions>
