import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { listRecordings } from '../../recordings/listRecordings'
import { stopRecording } from '../../recordings/recorder/stopRecording'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'
import { stopRtaRecording } from '../stopRtaRecording'

export const oscStopRecordingTool = defineTool({
  name: 'osc_stop_recording',
  description:
    'Stop what osc_start_recording started: the meters and analyser (what they hold; osc_generate_spectrogram_png draws them) and the multitrack recording running now, if any.',
  input: z.object({ deviceId: deviceIdArg }),
  permission: 'mixing.control',
  run: async ({ deviceId }, caller) => {
    checkDeviceId(deviceId)
    const meters = stopRtaRecording()
    const running = listRecordings().find((r) => r.status === 'recording')
    const audio = running ? await stopRecording(running.id, caller) : null
    return { meters, audio }
  },
})
