import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { cancelAiMixingImport } from '../../recordings/aiMixing/cancelAiMixingImport'

export const recordingImportAiMixingCancelTool = defineTool({
  name: 'recording_import_ai_mixing_cancel',
  description:
    "Stop the import of AI Mixing's recordings: those already over stay, the one being copied and those waiting are taken out (they can be brought again). One alone: recording_delete.",
  input: z.object({}),
  permission: 'mixing.control',
  run: async () => ({ cancelled: await cancelAiMixingImport() }),
})
