import { z } from 'zod'

import { recordingIdArg } from './recordingArgs'
import { defineTool } from '../../mcp/defineTool'
import { deleteRecording } from '../../recordings/deleteRecording'

export const recordingDeleteTool = defineTool({
  name: 'recording_delete',
  description:
    'Delete a recording, its notes, analyses and audio files (files an import used in place stay); deleting one still importing cancels the import. Confirm with the user first: this cannot be undone.',
  input: z.object({ recordingId: recordingIdArg }),
  permission: 'mixing.control',
  run: ({ recordingId }) => deleteRecording(recordingId),
})
