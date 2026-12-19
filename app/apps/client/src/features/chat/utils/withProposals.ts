import type { ProgramProposalCard } from '~/features/program-proposals/types'
import type { ProposalCard } from '~/features/proposals/types'
import type { ChatMessage } from '../types'

/**
 * Each card with its proposal (to the control room, or a program change); a
 * card whose proposal is no longer there (past its time, or no longer this
 * reader's to see) goes.
 */
export function withProposals(
  messages: ChatMessage[],
  proposals: ProposalCard[],
  programProposals: ProgramProposalCard[] = [],
): ChatMessage[] {
  const byId = new Map(proposals.map((proposal) => [proposal.id, proposal]))
  const programById = new Map(programProposals.map((p) => [p.id, p]))
  return messages.flatMap((message) => {
    if (!message.proposalId) return [message]
    const proposal = byId.get(message.proposalId)
    if (proposal) return [{ ...message, proposal }]
    const programProposal = programById.get(message.proposalId)
    return programProposal ? [{ ...message, programProposal }] : []
  })
}
