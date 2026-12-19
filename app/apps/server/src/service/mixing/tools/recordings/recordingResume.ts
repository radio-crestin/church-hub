import { z } from 'zod'

import { recordingIdArg } from './recordingArgs'
import { defineTool } from '../../mcp/defineTool'
import { pauseRecording } from '../../recordings/recorder/pauseRecording'
import { runningRecordingId } from '../../recordings/recorder/runningRecordingId'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const recordingResumeTool = defineTool({
  name: 'recording_resume',
  description:
    'Resume a paused multitrack recording: it goes on at the end of the same tracks.',
  input: z.object({
    recordingId: recordingIdArg.optional(),
    deviceId: deviceIdArg,
  }),
  permission: 'mixing.control',
  run: ({ recordingId, deviceId }) => {
    checkDeviceId(deviceId)
    return pauseRecording(runningRecordingId(recordingId), false)
  },
})
