import { proposalsChanged } from './proposalsChanged'
import type { ProposalOutcome, ProposalRecord } from './types'
import { upsertProposal } from './upsertProposal'
import { waitingProposal } from './waitingProposal'

/**
 * The operator's answer to a waiting proposal: presented, added to the
 * program, or dismissed. The proposer sees it at once.
 * @throws ProposalError 404 when gone, 409 once answered
 */
export function decideProposal(
  id: string,
  state: ProposalOutcome | 'dismissed',
  decidedBy: string,
): ProposalRecord {
  const decided: ProposalRecord = {
    ...waitingProposal(id),
    state,
    decidedAt: Date.now(),
    decidedBy,
  }
  upsertProposal(decided)
  proposalsChanged()
  return decided
}
