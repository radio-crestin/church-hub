import { readProposal } from './store/readProposal'
import { upsertProposal } from './store/upsertProposal'
import type { MixProposal } from './types'
import { MixingInputError } from '../console/mixingErrors'
import { pingIfShown } from '../map/pingIfShown'
import { emitMixingEvent } from '../mixingEvents'

/** A person dismisses a proposal: nothing is written; the agent sees it in proposal_list. */
export function dismissProposal(
  id: string,
  userId: number | null,
): MixProposal {
  const proposal = readProposal(id)
  if (proposal.status !== 'pending') {
    throw new MixingInputError(
      `That proposal was ${proposal.status} already`,
      'proposalDecided',
    )
  }
  const dismissed: MixProposal = {
    ...proposal,
    status: 'dismissed',
    decidedAt: Date.now(),
    decidedBy: userId,
  }
  upsertProposal(dismissed)
  pingIfShown(id)
  emitMixingEvent({ type: 'proposals' })
  return dismissed
}
