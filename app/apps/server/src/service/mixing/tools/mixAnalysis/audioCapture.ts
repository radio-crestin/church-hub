import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { captureAudio } from '../../mixAnalysis/captureAudio'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const audioCaptureTool = defineTool({
  name: 'audio_capture',
  description:
    "Take the console's channels as audio for the mix analysis (audio_analyze, audio_spectrogram), changing nothing on the console. " +
    "Each USB send is one track, at the point its routing takes the channel (`point`: socket, input = before any processing, pre-eq, post-eq, pre-fader = after the channel's processing, post-fader; or the main mix): a channel sent twice gives its pre and post. " +
    "While a recording runs it reads the recording's own files (the last `seconds`) and captures nothing more; otherwise it records the sends as routed now for `seconds`. " +
    "What isn't on a USB send is listed in `missing` (usb_routing_get shows the routing; changing it is the operator's). Fine during a service: nobody hears it and nothing on the console moves. " +
    'Returns a captureId; the last 10 are kept.',
  input: z.object({
    deviceId: deviceIdArg,
    channels: z
      .array(z.number().int().min(1).max(40))
      .optional()
      .describe('Channels to take; every channel on a USB send when left out'),
    main: z
      .boolean()
      .optional()
      .describe(
        'The main mix too (when it is on USB sends); included when channels is left out',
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
    const {
      consoleKey: _key,
      tracks,
      ...capture
    } = await captureAudio(input, caller.signal)
    return {
      ...capture,
      tracks: tracks.map(({ path: _path, ...track }) => track),
      next: 'audio_analyze {captureId} for the numbers; audio_spectrogram {captureId, track} to look at one.',
    }
  },
})
