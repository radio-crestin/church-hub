import { z } from 'zod'

import { noteByArg, noteTrackArg, recordingIdArg } from './recordingArgs'
import { defineTool } from '../../mcp/defineTool'
import { updateRecordingNote } from '../../recordings/notes/updateRecordingNote'

export const recordingNoteUpdateTool = defineTool({
  name: 'recording_note_update',
  description:
    'Change a note: its text, the track it is about (null: all tracks) or its moment (null: the whole take).',
  input: z.object({
    recordingId: recordingIdArg,
    noteId: z.string().describe("The note's id (recording_list)"),
    text: z.string().min(1).optional(),
    track: noteTrackArg.nullable().optional(),
    atMs: z.number().min(0).nullable().optional(),
    by: noteByArg,
  }),
  permission: 'mixing.control',
  run: ({ recordingId, noteId, by, ...change }, caller) =>
    updateRecordingNote(recordingId, noteId, {
      ...change,
      by: by ?? caller.kind,
    }),
})
