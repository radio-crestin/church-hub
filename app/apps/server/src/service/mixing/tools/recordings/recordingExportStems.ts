import { z } from 'zod'

import { recordingIdArg } from './recordingArgs'
import { defineTool } from '../../mcp/defineTool'
import { exportStems } from '../../recordings/exportStems'

export const recordingExportStemsTool = defineTool({
  name: 'recording_export_stems',
  description:
    'Copy a recording\'s tracks as WAV stems into a folder on the computer running Church Hub (a full path; default: Downloads/<recording name>). Files already there are kept: a copy gets " (2)".',
  input: z.object({
    recordingId: recordingIdArg,
    folder: z.string().optional(),
  }),
  permission: 'mixing.control',
  run: ({ recordingId, folder }) => exportStems(recordingId, folder),
})
