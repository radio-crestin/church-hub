import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { deleteSoundNote } from '../../notes'

export const soundNoteDeleteTool = defineTool({
  name: 'sound_note_delete',
  description:
    "Delete a sound note. A person may delete any note; an agent only agents' notes, and only when the user asked.",
  input: z.object({ noteId: z.string().min(1) }),
  permission: 'mixing.control',
  run: ({ noteId }, caller) => deleteSoundNote(noteId, caller),
})
