import { IncomingProposals } from './IncomingProposals'
import { MyProposals } from './MyProposals'
import { useProposalRole } from '../hooks/useProposalRole'
import { useProposals } from '../hooks/useProposals'
import { waitingProposals } from '../utils/waitingProposals'

/**
 * The proposals a section shows: the waiting ones to answer for the
 * operator, one's own with their answers for the proposer.
 */
export function ProposalsList() {
  const { canAnswer } = useProposalRole()
  const { data: proposals = [] } = useProposals()
  return canAnswer ? (
    <IncomingProposals proposals={waitingProposals(proposals)} />
  ) : (
    <MyProposals proposals={proposals} />
  )
}
