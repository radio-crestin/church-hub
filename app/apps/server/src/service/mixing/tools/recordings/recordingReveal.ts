import { z } from 'zod'

import { recordingIdArg } from './recordingArgs'
import { defineTool } from '../../mcp/defineTool'
import { revealRecording } from '../../recordings/revealRecording'

export const recordingRevealTool = defineTool({
  name: 'recording_reveal',
  description:
    "Open the folder with the recording's sound in Finder, Explorer or the file manager on the computer running Church Hub. An import's may be its own folder, where its files stayed. Returns the folder and one of the files in it.",
  input: z.object({
    recordingId: recordingIdArg,
    open: z
      .boolean()
      .default(true)
      .describe('false: open nothing, only say where the folder is'),
  }),
  permission: 'mixing.control',
  run: ({ recordingId, open }) => revealRecording(recordingId, open),
})
