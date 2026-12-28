import { z } from 'zod'

import { mixerRefArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { applyConfiguration } from '../../mixers/configurations/applyConfiguration'

export const mixerConfigurationApplyTool = defineTool({
  name: 'mixer_configuration_apply',
  description:
    'Switch a mixer to one of its configurations (list_mixers; 0 is its default one, how it was before a saved one was used). On a console, what differs from now is written as one change set (`groupId`), "Switched to <name>", that osc_undo_change takes back at once, through the same safety rules as any change; routing and +48V stay as they are. `dryRun` only says what would change (`planned` for a console, `sections` for the virtual mixer). Say which mixer it acts on when you propose it.',
  input: z.object({
    mixer: mixerRefArg,
    configId: z.number().int(),
    dryRun: z.boolean().optional(),
    reason: z.string().max(500).optional(),
  }),
  permission: 'mixing.control',
  run: ({ mixer, configId, dryRun, reason }, caller) =>
    applyConfiguration(
      mixer,
      configId,
      { dryRun },
      writerOf(caller, reason ?? null),
    ),
})
