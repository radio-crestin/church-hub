import { z } from 'zod'

import { checkCaptureLevel } from '../../capture/level/checkCaptureLevel'
import { setupIdInput } from '../../capture/schemas'
import { defineTool } from '../../mcp/defineTool'

export const captureLevelCheckTool = defineTool({
  name: 'capture_level_check',
  description:
    "Listen to a \"mixer\" capture setup's mic for a few seconds on the console's input meter of its channel (before the fader) while the user talks or claps at it from about 1 m, or a speaker plays quiet pink noise, and report its level (peak, the level while it sounded, the noise floor) with a verdict: no-signal, too-low, low, ok, hot, clipping, or unsteady. A mic heard on another channel instead is named (louderOn). Suggests a preamp gain for a -18 dBFS peak (apply it with capture_configure_mixer_input gainDb). Kept as the setup's last level check. The computer's own capture is not checked yet (it comes when Church Hub records audio), so an interface setup is refused.",
  input: z.object({
    setupId: setupIdInput,
    seconds: z
      .number()
      .min(0.5)
      .max(30)
      .default(3)
      .describe('How long to listen'),
    simulate: z
      .object({
        levelDbfs: z.number().describe("The level the mic's channel reads"),
        noiseFloorDbfs: z
          .number()
          .optional()
          .describe('The channel with nothing on it (default 40 dB under)'),
      })
      .optional()
      .describe('Dry run: the channel reads this level (no console needed)'),
  }),
  permission: 'mixing.control',
  run: ({ setupId, ...options }, caller) =>
    checkCaptureLevel(setupId, { ...options, abort: caller.signal }),
})
