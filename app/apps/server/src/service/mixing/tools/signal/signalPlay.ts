import { resolve } from 'node:path'
import { z } from 'zod'

import { signalArg } from './signalInputs'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import {
  playSignal,
  SIGNAL_MAX_PEAK_DBFS,
  SIGNAL_MAX_SECONDS,
} from '../../signal/play/playSignal'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const signalPlayTool = defineTool({
  name: 'signal_play',
  description: `Play a test signal (pink noise, a log sweep, a tone, a synthetic voice) or any audio file into one or more console channels through their USB returns, looping until playback_stop or stopAfterSeconds (at most ${SIGNAL_MAX_SECONDS} s). The channels switch to USB first and go back to their inputs on stop, on error and when Church Hub quits (as playback_start). Refused while a service is live (streaming or OBS recording), while a recording or another playback runs. Starts quiet (peak -20 dBFS, never above ${SIGNAL_MAX_PEAK_DBFS}): the channel faders and sends decide how loud it is in the room, so check them first and warn the user. To play a recording's track into a channel, use playback_start.`,
  input: z.object({
    deviceId: deviceIdArg,
    channels: z
      .array(z.number().int().min(1).max(40))
      .min(1)
      .describe('Channels to play into'),
    signal: signalArg.optional(),
    file: z
      .string()
      .optional()
      .describe('An audio file on this computer instead of a test signal'),
    peakDbfs: z
      .number()
      .min(-60)
      .max(SIGNAL_MAX_PEAK_DBFS)
      .default(-20)
      .describe('Test signal peak level'),
    loop: z.boolean().default(true),
    stopAfterSeconds: z
      .number()
      .int()
      .min(1)
      .max(SIGNAL_MAX_SECONDS)
      .default(SIGNAL_MAX_SECONDS)
      .describe('Stops by itself after this long'),
    audioDevice: z.string().optional(),
  }),
  permission: 'mixing.control',
  run: (input, caller) => {
    checkDeviceId(input.deviceId)
    if (!input.signal === !input.file) {
      throw new MixingInputError('Give either a signal or a file.')
    }
    const source = input.file
      ? { file: resolve(input.file) }
      : { signal: { ...input.signal!, peakDbfs: input.peakDbfs } }
    return playSignal(
      {
        source,
        channels: [...new Set(input.channels)],
        loop: input.loop,
        stopAfterSeconds: input.stopAfterSeconds,
        audioDevice: input.audioDevice,
      },
      caller,
    )
  },
})
