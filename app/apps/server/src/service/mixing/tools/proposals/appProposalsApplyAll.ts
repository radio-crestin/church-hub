import { z } from 'zod'

import { requirePerson } from './requirePerson'
import { defineTool } from '../../mcp/defineTool'
import { applyAllProposals } from '../../proposals/applyAllProposals'

export const appProposalsApplyAllTool = defineTool({
  name: 'app_proposals_apply_all',
  description:
    'For the app: the person applies every pending proposal that can be applied now, oldest first. One console backup comes first (when one is for the console), then each is its own change group, ' +
    'undone on its own in Changes. Those for another console or its Host FX slots, and setup changes (routing, +48V) without `mixing.setup`, stay pending, with why (`left`).',
  input: z.object({}),
  permission: 'mixing.control',
  run: (_input, caller) => {
    requirePerson(caller)
    return applyAllProposals(caller.userId, caller.permissions)
  },
})
