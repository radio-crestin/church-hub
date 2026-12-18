import { z } from 'zod'

import { configureMixerInput } from '../../capture/mixer/configureMixerInput'
import { setupIdInput } from '../../capture/schemas'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { allowWhileLiveInput } from '../../measure/schemas'
import { reasonArg } from '../console/schemas'

export const captureConfigureMixerInputTool = defineTool({
  name: 'capture_configure_mixer_input',
  description:
    "Make a \"mixer\" capture setup's console input a measurement-mic input: phantom power and preamp gain, the channel labelled MEAS MIC with its processing off (polarity, low cut, gate, dynamics, EQ, insert), kept out of the PA (main and every send off; the fader stays), and the raw input on a known USB channel (X32: the card block of 8 carries local inputs; X Air: the channel takes the input and a USB send carries its socket at tap AIN). Only what differs is written, as one change set in the change log (your name and reason, undoable); the console is read back, and the setup is marked configured when it holds every value. Run capture_restore_mixer_input afterwards to put everything back. The operator's locks and the one-change-set-per-10-s limit apply; the preacher's channel is refused. An agent asks the user before any phantom power or gain change and passes userAgreed: true. Refused while the service is streamed or recorded (OBS or Church Hub) unless the user confirms (allowWhileLive).",
  input: z.object({
    setupId: setupIdInput,
    gainDb: z
      .number()
      .min(-12)
      .max(60)
      .optional()
      .describe('A new preamp gain, dB'),
    phantom: z.boolean().optional().describe('Phantom power on or off'),
    dryRun: z
      .boolean()
      .default(false)
      .describe('Only return the values it would write'),
    userAgreed: z
      .boolean()
      .default(false)
      .describe(
        'An agent: true once the user agreed to the phantom power and gain this writes (asked before any phantom or gain change)',
      ),
    allowWhileLive: allowWhileLiveInput,
    reason: reasonArg,
  }),
  permission: 'mixing.control',
  run: ({ setupId, reason, ...options }, caller) =>
    configureMixerInput(setupId, options, writerOf(caller, reason ?? null)),
})
