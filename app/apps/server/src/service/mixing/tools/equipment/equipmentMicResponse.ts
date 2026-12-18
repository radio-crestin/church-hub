import { z } from 'zod'

import { polarPatternField } from './profileFields'
import { getProfile, micReport } from '../../equipment'
import { defineTool } from '../../mcp/defineTool'

export const equipmentMicResponseTool = defineTool({
  name: 'equipment_mic_response',
  description:
    "What a mic's response and pattern mean on its channel, from its profile: the response curve (0 dB at 1 kHz, with the datasheet it was read from) and its features (roll-offs, presence peak, bumps and dips), octave-band levels, a starting EQ (compensationEq) that takes back half of each bump and dip (at most ±6 dB), the pattern's nulls and rear and side pickup (where wedges go), and advice (phantom, proximity, where feedback rings first). Use it to set a channel's starting EQ (keep a vocal mic's presence peak unless the voice is harsh) and to reason about feedback from the monitors' angles. pattern picks one of a multi-pattern mic's patterns. response is null when no curve is known: never make one up.",
  input: z.object({
    id: z
      .string()
      .max(200)
      .min(1)
      .describe('Mic id or model name, e.g. "shure-sm58", "SM58", "e609"'),
    pattern: polarPatternField.optional(),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ id, pattern }) => micReport(getProfile(id, 'mic'), pattern),
})
