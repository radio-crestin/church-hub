import { z } from 'zod'

import { listHistory } from '../../analysis/listHistory'
import { resolveWorkspace } from '../../analysis/resolveWorkspace'
import type { WorkspaceKind } from '../../analysis/types'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'

export const workspaceGetTool = defineTool({
  name: 'workspace_get',
  description:
    "The console's and the room's workspace folders on this computer: where to keep what should outlast this session (analysis results, plots, " +
    'scripts, exports, the pages you showed), dated under history/<date> <time> <topic>/, and what is there already (newest first). Read the history ' +
    'before repeating an analysis: compare with last time. Findings go in the memory (*_memory_add_observation); the evidence goes here. ' +
    'Python: church_hub.data.workspace(), new_history(), history().',
  input: z.object({
    kind: z
      .enum(['mixer', 'room'])
      .optional()
      .describe(
        "mixer (the console) or room (default both: the chosen console's, and the room's when roomId is given)",
      ),
    deviceId: z
      .string()
      .optional()
      .describe(
        'A console id from osc_list_devices (default the chosen console)',
      ),
    roomId: z
      .string()
      .optional()
      .describe(
        'A room id (Church Hub has no rooms of its own yet: any short name, e.g. "main-hall")',
      ),
    limit: z
      .number()
      .int()
      .min(1)
      .max(500)
      .optional()
      .describe('History entries per folder (default 20)'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ kind, deviceId, roomId, limit }) => {
    const kinds: WorkspaceKind[] = kind ? [kind] : ['mixer', 'room']
    const out: Record<string, unknown> = {}
    for (const k of kinds) {
      try {
        const workspace = resolveWorkspace(k, k === 'mixer' ? deviceId : roomId)
        out[k] = {
          ...workspace,
          history: listHistory(workspace.dir, limit ?? 20),
        }
      } catch (error) {
        // Asked for both: no room (or no console) still returns the other.
        if (kind || !(error instanceof MixingInputError)) throw error
        out[k] = { error: error.message }
      }
    }
    return out
  },
})
