import { z } from 'zod'

import { recordingIdArg } from './recordingArgs'
import { defineTool } from '../../mcp/defineTool'
import { renameRecording } from '../../recordings/renameRecording'

export const recordingUpdateTool = defineTool({
  name: 'recording_update',
  description: 'Rename a recording.',
  input: z.object({ recordingId: recordingIdArg, name: z.string().min(1) }),
  permission: 'mixing.control',
  run: ({ recordingId, name }) => renameRecording(recordingId, name),
})
