import { z } from 'zod'

import { sessionIdArg } from './signalInputs'
import { defineTool } from '../../mcp/defineTool'
import { listenInputs } from '../../signal/listen/listenInputs'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

const channelList = z.array(z.number().int().min(1).max(40))

export const inputListenTool = defineTool({
  name: 'input_listen',
  description:
    'Listen to the input meters for a few seconds while something plays into the mics (a performer, the USB test signal, a phone) and judge each channel: no signal, too low, low, ok, hot, clipping, or unsteady (the sound came and went). The level is taken while the signal is actually there (activeDbfs), not as a mean over the pauses, and the channel\'s own noise floor is measured too. target = the channel(s) the sound is meant for; reference = channels listed only to compare, judged on their own level and never on patching. Only a target is checked for patching, and only a target with no signal of its own (more than 20 dB under another channel AND at its noise floor) counts as a patching mistake; anything else is bleed from the next mic, normal on an open stage. With startOn the tool puts a one-button prompt on the phone page (signal_phone_start) and listens from the tap, so a timed test ("clap for 8 s after tapping Start") needs no agent turn in between. It never writes to the console: fine during a service and while a recording runs.',
  input: z.object({
    deviceId: deviceIdArg,
    channels: channelList
      .min(1)
      .describe('Every channel to report (targets and references together)'),
    target: channelList
      .optional()
      .describe(
        'The channel(s) the sound is meant for. With one channel in channels and no target, that channel is the target. With several and no target, nothing is checked for patching',
      ),
    reference: channelList
      .optional()
      .describe(
        'Channels listed only to compare: level and bleed, never a patching check',
      ),
    seconds: z.number().min(1).max(30).default(4),
    source: z
      .enum(['live', 'usb', 'phone'])
      .default('live')
      .describe('What makes the sound: the advice differs'),
    startOn: z
      .object({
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
          .describe(
            'Counted down on the page after the tap, before the window',
          ),
        step: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe(
            'Which step of the session shows the prompt (default the first)',
          ),
        waitSeconds: z
          .number()
          .min(5)
          .max(600)
          .default(180)
          .describe('How long to wait for the tap'),
      })
      .optional()
      .describe(
        'Show a one-button prompt on the phone page and listen from the tap instead of from this call',
      ),
  }),
  // It writes nothing to the console, but startOn puts a prompt on the phone page, as signal_phone_check does.
  permission: 'mixing.control',
  run: ({ deviceId, startOn, ...input }, caller) => {
    checkDeviceId(deviceId)
    return listenInputs(
      {
        ...input,
        ...(startOn && {
          startOn: {
            sessionId: startOn.sessionId,
            step: startOn.step,
            waitSeconds: startOn.waitSeconds,
            prompt: {
              text: startOn.prompt,
              ...(startOn.button && { button: startOn.button }),
              ...(startOn.countdownS !== undefined && {
                countdownS: startOn.countdownS,
              }),
            },
          },
        }),
      },
      caller.signal,
    )
  },
})
