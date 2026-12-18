import { z } from 'zod'

import { checkDeviceId } from './checkDeviceId'
import { deviceIdArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { stopRtaRecording } from '../stopRtaRecording'

export const oscStopRtaRecordingTool = defineTool({
  name: 'osc_stop_rta_recording',
  description:
    "Stop the analyser recording and say what it holds (its length, how many samples, the bands' frequencies); null when none was running. Then look at it with osc_generate_spectrogram_png or read it with osc_generate_spectrogram.",
  input: z.object({ deviceId: deviceIdArg }),
  permission: 'mixing.control',
  run: ({ deviceId }) => {
    checkDeviceId(deviceId)
    return stopRtaRecording()
  },
})
