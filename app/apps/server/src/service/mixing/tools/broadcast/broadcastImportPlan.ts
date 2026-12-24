import { z } from 'zod'

import { aiMixingFilesArg } from './aiMixingFiles'
import { aiMixingSetup } from '../../broadcast/aiMixing/aiMixingSetup'
import { describeMix } from '../../broadcast/aiMixing/describeMix'
import { aiMixingFolders } from '../../broadcast/aiMixing/files/aiMixingFolders'
import { importBlocked } from '../../broadcast/aiMixing/importBlocked'
import { importPlan } from '../../broadcast/aiMixing/importPlan'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { defineTool } from '../../mcp/defineTool'
import { englishText } from '../../planText/englishText'

export const broadcastImportPlanTool = defineTool({
  name: 'broadcast_import_plan',
  description:
    "What importing AI Mixing's virtual mixer would bring, with nothing changed: finds AI Mixing's setup on this " +
    'computer (or takes its files) and only reads it. Answers the mix it brings, the one it replaces, the sound card ' +
    "settings, what can't come (`left`, in plain words), whether everything is here already (`same`) and why it can't " +
    'be imported now (`blocked`). broadcast_import applies it, given its `fingerprint`.',
  input: z.object({ files: aiMixingFilesArg }),
  permission: 'mixing.setup',
  readOnly: true,
  run: async ({ files }) => {
    const setup = aiMixingSetup(files)
    if (!setup) return { found: false as const, looked: aiMixingFolders() }
    const plan = await importPlan(setup)
    return {
      found: true as const,
      from: {
        folder: setup.folder,
        files: setup.files,
        modifiedAt: setup.modifiedAt,
      },
      fingerprint: setup.fingerprint,
      brings: describeMix(plan.config),
      replaces: describeMix(readBroadcast().config),
      card: plan.card,
      buffer: plan.buffer,
      left: plan.left.map((said) => ({ said, text: englishText(said) })),
      same: plan.changes.length === 0,
      blocked: importBlocked(),
    }
  },
})
