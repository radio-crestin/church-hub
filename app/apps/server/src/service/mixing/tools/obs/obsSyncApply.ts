import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { applySyncResult } from '../../obs/run/applySyncResult'
import { SYNC_FILTER } from '../../obs/sync/syncScene'

export const obsSyncApplyTool = defineTool({
  name: 'obs_sync_apply',
  description:
    "Set the last measurement in OBS: the mixer audio's sync offset (delayed to the slowest camera) and a Render Delay on each faster camera " +
    `(a filter named "${SYNC_FILTER}"; other Render Delay filters are kept and counted). Refuses if those settings changed in OBS since the ` +
    'test, unless force. saveAs stores the result as a sync profile (for the scene the test measured). Show the user the before → after numbers; ' +
    'a second test checks it; obs_sync_undo puts the settings before back.',
  input: z.object({
    saveAs: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .optional()
      .describe(
        'Save the applied settings as this profile (e.g. the scene, the venue or rig)',
      ),
    force: z.boolean().optional(),
  }),
  permission: 'mixing.control',
  run: async (input) => {
    const { run, before, applied, profile } = await applySyncResult(input)
    return {
      before,
      applied,
      plan: run.plan,
      ...(profile && { savedProfile: profile.name }),
    }
  },
})
