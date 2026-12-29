import { z } from 'zod'

import { passingChanges } from '../../changes/passingChanges'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { captureAudio } from '../../mixAnalysis/captureAudio'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const audioCaptureTool = defineTool({
  name: 'audio_capture',
  description:
    "Take the console's channels as audio for the mix analysis (audio_analyze, audio_spectrogram). " +
    "Without `at` it changes nothing on the console: each USB send is one track, at the point its routing takes the channel (`point`: socket, input = before any processing, pre-eq, post-eq, pre-fader = after the channel's processing, post-fader; or the main mix): a channel sent twice gives its pre and post. " +
    "While a recording runs it reads the recording's own files (the last `seconds`) and captures nothing more; otherwise it records the sends as routed now for `seconds`. " +
    "What isn't on a USB send is listed in `missing` (usb_routing_get shows the routing). Fine during a service: nobody hears it and nothing on the console moves. " +
    "With `at` (X32 and the practice mixer, channels 1-32): it takes each channel at that point (input = after the low cut, pre-eq, post-eq, pre-fader, post-fader), several at once, by setting the routing for the capture's seconds and putting it back after, as one change-log group (an output on the USB card per channel, its source the channel's direct out and its tap `at`). " +
    'Nobody in the room hears a change unless an output it had to borrow fed something (a personal mixer, a speaker): `warnings` says which, and it is back when the capture ends. ' +
    'It is one change set of yours (the 10 s pace), refused while a recording runs (capture without `at` then), on an X Air (its sends have their taps: capture without `at`) and in a proposals-only session. ' +
    'Returns a captureId; the last 10 are kept.',
  input: z.object({
    deviceId: deviceIdArg,
    channels: z
      .array(z.number().int().min(1).max(40))
      .optional()
      .describe(
        'Channels to take; every channel on a USB send when left out (with `at`: required, 1-32)',
      ),
    main: z
      .boolean()
      .optional()
      .describe(
        'The main mix too (when it is on USB sends); included when channels is left out. Not with `at`',
      ),
    at: z
      .enum(['input', 'pre-eq', 'post-eq', 'pre-fader', 'post-fader'])
      .optional()
      .describe(
        'X32: take the channels at this point, setting the routing for the capture and putting it back after; as routed when left out',
      ),
    seconds: z.number().min(1).max(120).default(20),
    audioDevice: z
      .string()
      .optional()
      .describe(
        "The computer's audio device the console's USB comes in on (osc_list_audio_devices); found by itself when left out",
      ),
  }),
  permission: 'mixing.control',
  review: true,
  run: async ({ deviceId, ...input }, caller) => {
    checkDeviceId(deviceId)
    if (input.at && caller.review) {
      throw new MixingInputError(
        'A proposals-only session captures as routed: `at` changes the routing for the capture. Capture without `at`, or propose the tap change.',
      )
    }
    const {
      consoleKey: _key,
      tracks,
      ...capture
    } = await passingChanges(() =>
      captureAudio(input, writerOf(caller, null), caller.signal),
    )
    return {
      ...capture,
      tracks: tracks.map(({ path: _path, ...track }) => track),
      next: 'audio_analyze {captureId} for the numbers; audio_spectrogram {captureId, track} to look at one.',
    }
  },
})
