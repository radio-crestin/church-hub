import { z } from 'zod'

import { kindField } from './noteInputs'
import { defineTool } from '../../mcp/defineTool'
import { updateSoundNote } from '../../notes'

export const soundNoteUpdateTool = defineTool({
  name: 'sound_note_update',
  description:
    "Rewrite a sound note: fields left out stay, null clears why or event. A person may change any note; an agent only agents' notes (what the user wrote wins: write a new note saying why instead).",
  input: z.object({
    noteId: z.string().min(1),
    text: z.string().optional(),
    kind: kindField.optional(),
    why: z.string().nullable().optional(),
    event: z.string().nullable().optional(),
  }),
  permission: 'mixing.control',
  run: ({ noteId, ...patch }, caller) => updateSoundNote(noteId, patch, caller),
})
