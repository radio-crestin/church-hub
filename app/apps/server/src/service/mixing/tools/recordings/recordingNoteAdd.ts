import { z } from 'zod'

import { noteByArg, noteTrackArg, recordingIdArg } from './recordingArgs'
import { defineTool } from '../../mcp/defineTool'
import { addRecordingNote } from '../../recordings/notes/addRecordingNote'

export const recordingNoteAddTool = defineTool({
  name: 'recording_note_add',
  description:
    'Add a note to a recording, about one track or all of them ("snare mic swapped", "feedback at the chorus"), at a moment or about the whole take. Without atMs it goes at the current moment while recording or while the recording plays (or is paused) through the console, else about the whole take. The notes are in recording_list; a pause adds one by itself (by "auto", text "Paused", pausedForMs once it resumes): edit its text to say why.',
  input: z.object({
    recordingId: recordingIdArg,
    text: z.string().min(1),
    track: noteTrackArg.optional(),
    atMs: z
      .number()
      .min(0)
      .nullable()
      .optional()
      .describe(
        'Where in the recording (ms, pauses left out); null: the whole take',
      ),
    by: noteByArg,
  }),
  permission: 'mixing.control',
  run: ({ recordingId, by, ...input }, caller) =>
    addRecordingNote(recordingId, { ...input, by: by ?? caller.kind }, caller),
})
