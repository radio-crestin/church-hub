import { ProposalAnswerButtons } from './ProposalAnswerButtons'
import { ProposalSummary } from './ProposalSummary'
import type { Proposal } from '../types'

/** A waiting proposal, for the operator: present it, add it, or dismiss it. */
export function IncomingProposalRow({ proposal }: { proposal: Proposal }) {
  return (
    <li
      className="flex flex-col gap-2 px-3 py-3"
      data-testid="incoming-proposal"
    >
      <ProposalSummary proposal={proposal} showProposer />
      <ProposalAnswerButtons proposal={proposal} />
    </li>
  )
}
