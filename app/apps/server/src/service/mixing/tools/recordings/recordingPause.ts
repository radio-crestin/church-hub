import { z } from 'zod'

import { recordingIdArg } from './recordingArgs'
import { defineTool } from '../../mcp/defineTool'
import { pauseRecording } from '../../recordings/recorder/pauseRecording'
import { runningRecordingId } from '../../recordings/recorder/runningRecordingId'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const recordingPauseTool = defineTool({
  name: 'recording_pause',
  description:
    'Pause a multitrack recording (the one running when recordingId is omitted): nothing is written until recording_resume, the paused time is left out of the tracks, and a "Paused" note marks the spot (edit its text to say why). pausedAt is set while paused.',
  input: z.object({
    recordingId: recordingIdArg.optional(),
    deviceId: deviceIdArg,
  }),
  permission: 'mixing.control',
  run: ({ recordingId, deviceId }) => {
    checkDeviceId(deviceId)
    return pauseRecording(runningRecordingId(recordingId), true)
  },
})
