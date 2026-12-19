import { z } from 'zod'

import { showHighlight } from '../../map/showHighlight'
import { defineTool } from '../../mcp/defineTool'
import { mixValueInput, targetKeyInput } from '../../mcp/schemas'
import { toMixValues } from '../../mcp/toMixValues'
import { parseTargetKey } from '../../parseTargetKey'
import { mixerArg } from '../console/schemas'

export const mapHighlightTool = defineTool({
  name: 'map_highlight',
  description:
    "Map mode: before you change the console, show the person what you are about to touch. The controls are outlined in Church Hub's Mixing page with your reason. Give `controls` to only show them, or `changes` to propose values: they are saved as a proposal (proposal_list), and the person presses Apply or Dismiss (map_status tells you which; nothing is written until they apply, a console backup is taken first, and an applied proposal is logged as yours and can be undone). A new highlight replaces the last; map_clear removes it. Use it at each playbook step that touches the console (give playbookId and step). The highlight says which mixer it acts on (`target`): the connected console.",
  input: z.object({
    reason: z
      .string()
      .min(1)
      .max(200)
      .describe(
        'What you are about to do, in plain words: "Lower the choir mics 3 dB".',
      ),
    controls: z
      .array(
        z.object({
          target: targetKeyInput,
          param: z
            .string()
            .optional()
            .describe(
              'The parameter (`level`, `eq/2/g`); omit for the strip as a whole.',
            ),
        }),
      )
      .max(64)
      .optional()
      .describe('Controls to outline without proposing values.'),
    changes: z
      .array(mixValueInput)
      .max(64)
      .optional()
      .describe('Values to propose: the person applies or dismisses them.'),
    playbookId: z
      .string()
      .optional()
      .describe('The playbook being run, if any.'),
    step: z.number().int().min(1).optional().describe('Its step number.'),
    mixer: mixerArg,
  }),
  permission: 'mixing.control',
  review: true,
  run: (input, caller) =>
    showHighlight(
      {
        reason: input.reason,
        controls: (input.controls ?? []).map(({ target, param }) => ({
          target: parseTargetKey(target),
          param: param ?? null,
        })),
        changes: toMixValues(input.changes ?? []),
        playbookId: input.playbookId,
        step: input.step,
        mixer: input.mixer,
      },
      caller,
    ),
})
