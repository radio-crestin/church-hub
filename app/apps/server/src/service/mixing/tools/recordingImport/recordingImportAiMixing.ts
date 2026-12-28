import { z } from 'zod'

import { aiMixingFolderArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { startAiMixingImport } from '../../recordings/aiMixing/startAiMixingImport'

export const recordingImportAiMixingTool = defineTool({
  name: 'recording_import_ai_mixing',
  description:
    'Bring AI Mixing\'s recordings into Church Hub (ids from recording_import_ai_mixing_scan, or "all"), each as it was: name, date, tracks with their channels, notes at their moments, and the same sound, copied, so it plays without AI Mixing. One already here is never brought twice, and one with nothing to hear never comes (noSound says why). Runs in the background, one after another: recording_list shows each "importing" with imported.progress, and aiMixingImport for the whole. Refused while a service is live or a recording runs; an import under way waits then, and goes on by itself.',
  input: z.object({
    folder: aiMixingFolderArg,
    ids: z.union([z.array(z.string()).min(1), z.literal('all')]),
  }),
  permission: 'mixing.control',
  run: ({ folder, ids }) => startAiMixingImport(ids, folder),
})
