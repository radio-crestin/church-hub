import { z } from 'zod'

import { sessionIdArg } from './signalInputs'
import type { TapStart } from '../../signal/sessions/types'

/** A one-button prompt on the phone page (signal_phone_start) whose tap starts the window. */
export const startOnInput = z.object({
  sessionId: sessionIdArg,
  prompt: z
    .string()
    .min(1)
    .max(300)
    .describe(
      'What to do, in the phone\'s language, e.g. "Clap steadily for 8 s after tapping Start"',
    ),
  button: z
    .string()
    .min(1)
    .max(40)
    .optional()
    .describe("The single button's label (default: the page's Start)"),
  countdownS: z
    .number()
    .int()
    .min(0)
    .max(10)
    .optional()
    .describe('Counted down on the page after the tap, before the window'),
  step: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe('Which step of the session shows the prompt (default the first)'),
  waitSeconds: z
    .number()
    .min(5)
    .max(600)
    .default(180)
    .describe('How long to wait for the tap'),
})

/** The tool's startOn as the listening code takes it. */
export function toTapStart(startOn: z.infer<typeof startOnInput>): TapStart {
  return {
    sessionId: startOn.sessionId,
    ...(startOn.step !== undefined && { step: startOn.step }),
    waitSeconds: startOn.waitSeconds,
    prompt: {
      text: startOn.prompt,
      ...(startOn.button && { button: startOn.button }),
      ...(startOn.countdownS !== undefined && {
        countdownS: startOn.countdownS,
      }),
    },
  }
}
