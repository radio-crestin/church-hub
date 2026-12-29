import { z } from 'zod'

import { hearClip } from '../../hearing/hearClip'
import { MAX_HEAR_SECONDS } from '../../hearing/hearingDefaults'
import { defineTool } from '../../mcp/defineTool'

export const audioHearTool = defineTool({
  name: 'audio_hear',
  description:
    'Hear one capture track (audio_capture, or a simulated after from audio_simulate): a clip of at most ' +
    `${MAX_HEAR_SECONDS} s goes to an audio model with your question, and you get what it hears (tone, mud, harshness, ` +
    "hum, ringing, distortion, how it sits). Only while an administrator allows it (Settings › Mixing › Listening and analysis), because the audio leaves this computer; it's refused otherwise and nothing is sent. " +
    'Codex in a Church Hub chat on GPT-6.3 Astra hears the clip itself, in this turn; anyone else gets the answer of the model the setting chooses (Gemini, OpenRouter or OpenAI). ' +
    "The person's chat says what was sent and where. An ear, not a meter: check it against audio_analyze.",
  input: z.object({
    captureId: z.string(),
    track: z.number().int().min(1),
    question: z
      .string()
      .min(1)
      .max(1000)
      .describe('What to listen for: "Is the pastor\'s mic muddy or boxy?"'),
    fromS: z
      .number()
      .min(0)
      .default(0)
      .describe('Where in the capture the clip starts (s)'),
    seconds: z.number().min(1).max(MAX_HEAR_SECONDS).default(20),
  }),
  permission: 'mixing.control',
  review: true,
  run: (input, caller) => hearClip(input, caller),
})
