import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { getConsoleAudioDevice } from '../../recordings/consoleAudioDevices'
import { currentConsole } from '../../recordings/currentConsole'
import { startRecording } from '../../recordings/recorder/startRecording'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'
import { startRtaRecording } from '../startRtaRecording'

export const oscStartRecordingTool = defineTool({
  name: 'osc_start_recording',
  description:
    'Start recording everything at once: the console\'s meters and analyser (as osc_start_rta_recording) and, when a sound card is chosen for this console (osc_set_audio_device), its inputs as a multitrack recording with the USB routing as it is (recording_start with routing "keep"). Stop both with osc_stop_recording. For a multitrack recording that plans the routing, use recording_start.',
  input: z.object({
    deviceId: deviceIdArg,
    intervalMs: z
      .number()
      .int()
      .min(20)
      .max(5000)
      .default(100)
      .describe('Meter sample interval in ms (default 100)'),
    maxDurationSeconds: z
      .number()
      .min(1)
      .max(3600)
      .optional()
      .describe(
        'The meters stop by themselves after this long; the multitrack recording runs until osc_stop_recording',
      ),
    name: z.string().optional().describe('Name for the multitrack recording'),
  }),
  permission: 'mixing.control',
  run: async ({ deviceId, intervalMs, maxDurationSeconds, name }, caller) => {
    checkDeviceId(deviceId)
    const meters = await startRtaRecording({ intervalMs, maxDurationSeconds })
    const card = getConsoleAudioDevice(currentConsole().key)
    if (!card) {
      return {
        status: 'recording',
        meters,
        audio: null,
        note: 'Only the meters record: choose a sound card with osc_set_audio_device to record the inputs too.',
      }
    }
    const audio = await startRecording(
      { name, routing: 'keep', source: 'channels', remember: false },
      caller,
    )
    return {
      status: 'recording',
      meters,
      audio: 'recording' in audio ? audio.recording : null,
    }
  },
})
