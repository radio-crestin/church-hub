import { z } from 'zod'

import { aiMixingFilesArg } from './aiMixingFiles'
import { broadcastWriter } from './broadcastWriter'
import { writeResult } from './writeResult'
import { aiMixingSetup } from '../../broadcast/aiMixing/aiMixingSetup'
import { importBlocked } from '../../broadcast/aiMixing/importBlocked'
import { importPlan } from '../../broadcast/aiMixing/importPlan'
import { applyBroadcastTracked } from '../../broadcast/changes/applyBroadcastTracked'
import {
  MixingConflictError,
  MixingNotFoundError,
} from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { text } from '../../planText/planText'

/** The reason an import's changes are logged with: the app shows "Imported from AI Mixing". */
const IMPORT_REASON = 'import:ai-mixing'

export const broadcastImportTool = defineTool({
  name: 'broadcast_import',
  description:
    "Imports AI Mixing's virtual mixer into the broadcast mix, as broadcast_import_plan showed it: channels, groups, " +
    'effects and their values, master, profiles, rules and the sound card settings, in place of the setup here. Logged ' +
    'as one change set, which one undo takes back (osc_undo_change with its groupId). Refused while a service is live ' +
    "or the mix goes out. AI Mixing's files are only read. Whether the mix runs, and where it goes, stay as they are.",
  input: z.object({
    files: aiMixingFilesArg,
    fingerprint: z
      .string()
      .min(1)
      .describe(
        "The plan's: refused when AI Mixing saved its setup again since",
      ),
  }),
  permission: 'mixing.setup',
  run: async ({ files, fingerprint }, caller) => {
    const blocked = importBlocked()
    if (blocked) {
      throw new MixingConflictError(
        blocked === 'live'
          ? 'A service is live: nothing is imported until it ends.'
          : 'The broadcast mix is on air: nothing is imported until it is off.',
        text(`aiMixing.blocked.${blocked}`),
      )
    }
    const setup = aiMixingSetup(files)
    if (!setup) {
      throw new MixingNotFoundError(
        "AI Mixing's setup isn't on this computer: give its files.",
      )
    }
    if (setup.fingerprint !== fingerprint) {
      throw new MixingConflictError(
        'AI Mixing saved its setup again since the plan: plan it again.',
        text('aiMixing.changedSince'),
      )
    }
    const { changes } = await importPlan(setup)
    const result = await applyBroadcastTracked({
      ...broadcastWriter(caller, IMPORT_REASON),
      changes,
    })
    return writeResult(result)
  },
})
