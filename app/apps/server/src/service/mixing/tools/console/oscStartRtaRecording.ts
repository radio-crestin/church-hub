import { z } from 'zod'

import { checkDeviceId } from './checkDeviceId'
import { deviceIdArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { startRtaRecording } from '../startRtaRecording'

export const oscStartRtaRecordingTool = defineTool({
  name: 'osc_start_rta_recording',
  description:
    "Start recording the console's analyser (the frequency spectrum over time) and every strip's level, for a spectrogram later (osc_generate_spectrogram, osc_generate_spectrogram_png). A recording already running is stopped first. Stop it with osc_stop_rta_recording, or let it stop by itself after maxDurationSeconds.",
  input: z.object({
    deviceId: deviceIdArg,
    intervalMs: z
      .number()
      .int()
      .min(20)
      .max(5000)
      .default(100)
      .describe('Sample interval in ms (default 100: 10 samples a second)'),
    maxDurationSeconds: z
      .number()
      .min(1)
      .max(3600)
      .optional()
      .describe('Stops by itself after this long (at most an hour)'),
    source: z
      .string()
      .nullable()
      .optional()
      .describe(
        'The strip the analyser measures during the recording, as the console names it ("ch/01", "main/st"), where the console allows; omitted: what it measures now',
      ),
  }),
  permission: 'mixing.control',
  run: ({ deviceId, ...options }) => {
    checkDeviceId(deviceId)
    return startRtaRecording(options)
  },
})
