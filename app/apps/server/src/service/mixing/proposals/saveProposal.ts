import { randomUUID } from 'node:crypto'

import { proposalTarget } from './proposalTarget'
import { deleteOldProposals } from './store/deleteOldProposals'
import { upsertProposal } from './store/upsertProposal'
import type { MixProposal } from './types'
import { MixingInputError } from '../console/mixingErrors'
import { withModels } from '../console/withModels'
import type { ToolCaller } from '../mcp/types'
import type { MixerRef } from '../mixers/types'
import { emitMixingEvent } from '../mixingEvents'
import type { MixValue } from '../types'

export interface ProposalInput {
  reason: string
  evidence?: string | null
  changes: MixValue[]
  /** The mixer it is for: the chosen console when omitted. */
  mixer?: MixerRef
  playbookId?: string | null
  step?: number | null
}

/** Keeps an agent's proposal for a person to apply or dismiss; nothing is written to any mixer. */
export function saveProposal(
  input: ProposalInput,
  caller: Pick<ToolCaller, 'agent' | 'sessionId'>,
): MixProposal {
  if (input.changes.length === 0) {
    throw new MixingInputError('A proposal needs at least one change')
  }
  const proposal: MixProposal = {
    id: randomUUID(),
    agent: caller.agent,
    sessionId: caller.sessionId ?? null,
    reason: input.reason,
    evidence: input.evidence?.trim() || null,
    target: proposalTarget(input.mixer),
    changes: withModels(input.changes),
    status: 'pending',
    groupId: null,
    snapshotId: null,
    skipped: 0,
    playbookId: input.playbookId ?? null,
    step: input.step ?? null,
    createdAt: Date.now(),
    decidedAt: null,
    decidedBy: null,
  }
  upsertProposal(proposal)
  deleteOldProposals()
  emitMixingEvent({ type: 'proposals' })
  return proposal
}
