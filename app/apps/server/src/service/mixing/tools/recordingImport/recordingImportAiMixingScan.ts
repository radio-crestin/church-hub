import { z } from 'zod'

import { aiMixingFolderArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { scanSources } from '../../recordings/aiMixing/scanSources'

export const recordingImportAiMixingScanTool = defineTool({
  name: 'recording_import_ai_mixing_scan',
  description:
    "List AI Mixing's recordings to bring into Church Hub (newest first): this computer's, or those in a folder copied from another one. Each with its name, date, length, tracks, notes and bytes, what it lacks (missing), and its state: new (can be brought), here (brought before), importing, running (AI Mixing is still writing it), silent (nothing to hear in it: noSound says why). Also the free bytes and why nothing can be imported now (hold). AI Mixing's files are only read.",
  input: z.object({ folder: aiMixingFolderArg }),
  permission: 'mixing.control',
  readOnly: true,
  run: ({ folder }) => scanSources(folder),
})
