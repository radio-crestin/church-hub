import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { stageGains } from '../../recordings/analysis/stageGains'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'
import { recordingIdArg } from '../recordingTimeline/schemas'

export const recordingGainSuggestionsTool = defineTool({
  name: 'recording_gain_suggestions',
  description:
    'Preamp gains from a recorded event, before any live test: a recording of the real thing (singers on the night) is ' +
    'better evidence than someone speaking into the mics. Without recordingId it takes the newest finished recording ' +
    '(recorded here or imported) of the connected console with tracks on the channels. Per channel: the peak and 99th ' +
    'percentile of 100 ms peaks (over the recording and its loudest section), the gain the input had then (the ' +
    "recording's mixer state at the loudest section; an imported session has none: pass gainsThen from the user, else " +
    "today's gain is assumed, with a warning), today's gain (when the console is connected), where the peak would land " +
    "at today's gain, and the suggested gain: the 99th percentile into the target (-18 to -12 dBFS; playback and a " +
    'click, by their names, -12 to -6), the peak never above -6 dBFS, at most 6 dB per move (remainingDb: more after a ' +
    "check). summary compares it with today's gains. Nothing is changed: play the loudest section, then set each gain " +
    '(mixing_input) after the user agrees.',
  input: z.object({
    recordingId: recordingIdArg.optional(),
    deviceId: deviceIdArg,
    channels: z
      .array(z.number().int().min(1))
      .optional()
      .describe('Only these console channels'),
    gainsThen: z
      .record(z.string(), z.number())
      .optional()
      .describe(
        'Channel → the gain (dB) it had when recorded, when the recording has no mixer state',
      ),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ recordingId, deviceId, channels, gainsThen }, caller) => {
    checkDeviceId(deviceId)
    return stageGains(
      {
        recordingId,
        channels,
        ...(gainsThen && {
          gainsThen: Object.fromEntries(
            Object.entries(gainsThen).map(([c, g]) => [Number(c), g]),
          ),
        }),
      },
      caller.signal,
    )
  },
})
