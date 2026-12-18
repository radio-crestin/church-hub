import { z } from 'zod'

/** Which changes, as osc_list_changes shows them: by who, which strips, when, which set. */
export const changeFilterInput = z.object({
  ids: z
    .array(z.number().int())
    .optional()
    .describe('These changes, by id (osc_list_changes)'),
  groupId: z
    .string()
    .optional()
    .describe('One change set: an agent run, a restore, a drag'),
  agent: z
    .string()
    .optional()
    .describe(
      'One agent\'s session: everything it changed, by its name ("Claude Code")',
    ),
  sources: z
    .array(z.enum(['operator', 'console', 'ai', 'automation', 'undo']))
    .optional()
    .describe(
      'Who made them: a person in Church Hub, the desk, an agent, automation, an undo',
    ),
  targets: z
    .array(z.string())
    .optional()
    .describe('Only these strips: `channel:3`, `bus:1`, `main`'),
  since: z.number().int().optional().describe('From this moment (Unix ms)'),
  until: z.number().int().optional().describe('Up to this moment (Unix ms)'),
})

/** The input as the change log's filter. */
export function toChangeFilter({
  agent,
  ...filter
}: z.infer<typeof changeFilterInput>) {
  return { ...filter, agents: agent === undefined ? undefined : [agent] }
}
