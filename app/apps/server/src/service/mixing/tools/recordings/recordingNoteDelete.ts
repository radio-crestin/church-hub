import { z } from 'zod'

import { recordingIdArg } from './recordingArgs'
import { defineTool } from '../../mcp/defineTool'
import { deleteRecordingNote } from '../../recordings/notes/deleteRecordingNote'

export const recordingNoteDeleteTool = defineTool({
  name: 'recording_note_delete',
  description:
    'Delete a note from a recording. A marker only leaves the recording: it stays in Changes.',
  input: z.object({ recordingId: recordingIdArg, noteId: z.string() }),
  permission: 'mixing.control',
  run: ({ recordingId, noteId }) => ({
    deleted: deleteRecordingNote(recordingId, noteId),
  }),
})
