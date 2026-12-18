import { z } from 'zod'

import { recordingIdArg } from './recordingArgs'
import { defineTool } from '../../mcp/defineTool'
import { revealRecording } from '../../recordings/revealRecording'

export const recordingRevealTool = defineTool({
  name: 'recording_reveal',
  description:
    "Open the recording's folder in Finder, Explorer or the file manager on the computer running Church Hub.",
  input: z.object({ recordingId: recordingIdArg }),
  permission: 'mixing.control',
  run: async ({ recordingId }) => ({
    opened: await revealRecording(recordingId),
  }),
})
