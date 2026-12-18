import { z } from 'zod'

import { sessionIdArg } from './signalInputs'
import { defineTool } from '../../mcp/defineTool'
import { checkPhoneMic } from '../../signal/checkPhoneMic'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const signalPhoneCheckTool = defineTool({
  name: 'signal_phone_check',
  description:
    "One mic of the phone check: first tell the user in your chat (with the page's link) \"Go to <mic>, hold your phone ~10 cm away, press Play, then tap I'm at the mic\"; the page says it too. It waits for the phone, listens on that mic's channel and writes the advice on the page, while the page shows the channel's level live. The level is judged on the signal while it is actually there (activeDbfs, pauses gated out) against what this mic at this preamp gain should give with a phone at the grille, not against fixed bands. With until \"ok\" (the default) it keeps listening in short windows while the user moves, updating the page after each one, and returns when the level is good, when it stops changing, or at maxSeconds. The step's channel is the target: only it is checked for patching, and only when it sits at its own noise floor while another channel is loud. Every check is kept in the session, so signal_phone_summary can compare the mics of one model with each other. Account for the phone speaker (phoneSpeaker) in what you conclude.",
  input: z.object({
    sessionId: sessionIdArg,
    deviceId: deviceIdArg,
    step: z
      .number()
      .int()
      .min(1)
      .optional()
      .describe('Which mic (1-based; default the current one)'),
    channel: z
      .number()
      .int()
      .min(1)
      .max(40)
      .optional()
      .describe("Channel to listen to (default the step's)"),
    seconds: z
      .number()
      .min(1)
      .max(30)
      .default(4)
      .describe('How long one listening window is'),
    waitSeconds: z
      .number()
      .min(5)
      .max(600)
      .default(180)
      .describe('How long to wait for the phone'),
    until: z
      .enum(['ok', 'once'])
      .default('ok')
      .describe(
        '"ok": keep listening in short windows while the user moves, until the level is good; "once": one window',
      ),
    maxSeconds: z
      .number()
      .min(5)
      .max(300)
      .default(60)
      .describe('With until "ok": give up listening after this long'),
    startOn: z
      .enum(['play', 'at-mic'])
      .default('at-mic')
      .describe(
        '"at-mic": listen from the moment the user taps "I\'m at the mic" (they press Play first and walk the last step). "play": listen from Play',
      ),
    gainDb: z
      .number()
      .optional()
      .describe(
        "The channel's preamp gain; read from the console when not given",
      ),
    trimDb: z
      .number()
      .optional()
      .describe(
        "The channel's digital trim (X32 preamp/trim); read from the console when not given. Taken out with the gain",
      ),
    simulate: z
      .object({
        levelDbfs: z.number().describe('The level the mic\'s channel "hears"'),
        thenDbfs: z
          .number()
          .optional()
          .describe(
            'With until "ok": the level from the second window on (the user moved closer)',
          ),
        stopAfterWindows: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe('The simulated phone stops playing during window N'),
        louderOn: z
          .object({
            channel: z.number().int().min(1),
            levelDbfs: z.number(),
          })
          .optional()
          .describe('Another channel hearing it louder'),
        noiseFloorDbfs: z
          .number()
          .optional()
          .describe(
            'The target channel with nothing on it (default 40 dB under its level)',
          ),
      })
      .optional()
      .describe(
        'Dry run: a simulated phone acts and the channel reads this level (no phone or console needed)',
      ),
  }),
  permission: 'mixing.control',
  run: ({ deviceId, ...input }, caller) => {
    if (!input.simulate) checkDeviceId(deviceId)
    return checkPhoneMic(input, caller.signal)
  },
})
