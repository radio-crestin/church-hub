import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { mixValueInput } from '../../mcp/schemas'
import { proposalValues } from '../../proposals/proposalValues'
import { saveProposal } from '../../proposals/saveProposal'

export const proposalSaveTool = defineTool({
  name: 'proposal_save',
  description:
    'Propose mix changes for the person to apply: they are saved (proposal_list) and shown in the Mixing page with your reason, your evidence and the mixer they are for, ' +
    'where the person presses Apply or Dismiss, or Apply all. Nothing is written until they apply: then a console backup is taken first, the values go through ' +
    "that mixer's own write path as your change, approved by them, and can be undone in Changes. One proposal per idea (one problem, its fix), smallest change first. " +
    'In a proposals-only session (the person chose to approve each change) this is how you change the mix: every write tool is refused there. ' +
    "The virtual mixer's Host FX: target `hostfx:<slotId>:<effectId>` (host_fx_slots), param `bypass` or a parameter's id (host_fx_params), in a proposal of its own; " +
    'no console backup is taken for those, and each is undone in Changes.',
  input: z.object({
    reason: z
      .string()
      .min(1)
      .max(200)
      .describe(
        'What it does and why, in plain words: "Cut 315 Hz on the pastor\'s mic: it booms".',
      ),
    evidence: z
      .string()
      .max(1000)
      .optional()
      .describe(
        'What you measured or heard that led to it (audio_analyze numbers, a spectrogram): "build-up +6 dB at 315 Hz, Q 1.4; masking the vocal".',
      ),
    changes: z
      .array(mixValueInput)
      .min(1)
      .max(64)
      .describe('The values to set.'),
    mixer: z
      .object({
        kind: z.enum(['console', 'virtual']),
        id: z.string().describe("The console's id, or `virtual`"),
      })
      .optional()
      .describe(
        'The mixer it is for (list_mixers): the connected console when omitted, the virtual mixer for Host FX values. A saved console that is not connected can be named: it is applied once that console is connected.',
      ),
    playbookId: z
      .string()
      .optional()
      .describe('The playbook being run, if any.'),
    step: z.number().int().min(1).optional().describe('Its step number.'),
  }),
  permission: 'mixing.view',
  review: true,
  run: (input, caller) =>
    saveProposal(
      {
        reason: input.reason,
        evidence: input.evidence,
        ...proposalValues(input.changes, input.mixer),
        playbookId: input.playbookId,
        step: input.step,
      },
      caller,
    ),
})
