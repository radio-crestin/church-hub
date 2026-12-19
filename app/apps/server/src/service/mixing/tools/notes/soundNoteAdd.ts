import { z } from 'zod'

import {
  bandIdField,
  bandSongIdField,
  kindField,
  NOTES,
  performerIdField,
  songIdField,
  stripField,
} from './noteInputs'
import { defineTool } from '../../mcp/defineTool'
import { addSoundNote } from '../../notes'

export const soundNoteAddTool = defineTool({
  name: 'sound_note_add',
  description: `Write a sound note on a strip, a song or a moment (or a performer or band): kind "heard" for what the user said it sounds like (their words, quoted), "wanted" for how they want it, "changed" for what you set and why (put the reason in why). Give the event. Facts about the room or the console go to the room or device memory. ${NOTES}`,
  input: z.object({
    kind: kindField,
    text: z.string().min(1),
    why: z.string().optional().describe('For a change: why'),
    event: z
      .string()
      .optional()
      .describe(
        'The service or rehearsal: "Sunday service", "rehearsal 14 Oct"',
      ),
    strip: stripField,
    songId: songIdField,
    performerId: performerIdField,
    bandId: bandIdField,
    bandSongId: bandSongIdField,
    roomId: z
      .string()
      .min(1)
      .optional()
      .describe("Where it was heard (default: the active console's room)"),
    date: z
      .string()
      .optional()
      .describe('When it was heard, ISO date-time; now when left out'),
    at: z.number().int().optional().describe('Or the moment as unix ms'),
  }),
  permission: 'mixing.control',
  review: true,
  run: (input, caller) => addSoundNote(input, caller),
})
