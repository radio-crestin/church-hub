import { z } from 'zod'

import { recordingIdArg } from './recordingArgs'
import { defineTool } from '../../mcp/defineTool'
import { runningRecordingId } from '../../recordings/recorder/runningRecordingId'
import { stopRecording } from '../../recordings/recorder/stopRecording'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const recordingStopTool = defineTool({
  name: 'recording_stop',
  description:
    'Stop a multitrack recording (the one running when recordingId is omitted): the files are closed and the USB routing it changed is put back. Returns the recording; droppedFrames > 0 means audio was lost because the computer fell behind (0 when every frame was written).',
  input: z.object({
    recordingId: recordingIdArg.optional(),
    deviceId: deviceIdArg,
  }),
  permission: 'mixing.control',
  run: ({ recordingId, deviceId }, caller) => {
    checkDeviceId(deviceId)
    return stopRecording(runningRecordingId(recordingId), caller)
  },
})
