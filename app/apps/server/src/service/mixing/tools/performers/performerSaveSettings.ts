import { z } from 'zod'

import { bandSongRef, roomIdField } from './performerInputs'
import { defineTool } from '../../mcp/defineTool'
import { savePerformerSettings } from '../../performers'

export const performerSaveSettingsTool = defineTool({
  name: 'performer_save_settings',
  description:
    "Save what a performer's channel is set to now (low cut, EQ, compressor, gate, fader, sends, read from the console) as their settings for this channel and song: the next service starts from it. Do it when the user is happy with a voice. The console's lines are kept, and a readable summary is returned.",
  input: z.object({
    performerId: z.string().max(200).min(1),
    channel: z
      .number()
      .int()
      .min(1)
      .max(32)
      .optional()
      .describe('Default: the channel of their mic on the stage'),
    roomId: roomIdField,
    bandId: z.string().max(200).min(1).optional(),
    songId: bandSongRef.optional().describe('Saved for this song of bandId'),
    why: z
      .string()
      .max(5000)
      .optional()
      .describe('What this setting is for: "her voice in the loud songs"'),
  }),
  permission: 'mixing.setup',
  run: (input) => savePerformerSettings(input),
})
