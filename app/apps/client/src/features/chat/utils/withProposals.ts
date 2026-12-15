import type { ProposalCard } from '~/features/proposals/types'
import type { ChatMessage } from '../types'

/**
 * Each card with its proposal; a card whose proposal is no longer there
 * (past its service day, or no longer this reader's to see) goes.
 */
export function withProposals(
  messages: ChatMessage[],
  proposals: ProposalCard[],
): ChatMessage[] {
  const byId = new Map(proposals.map((proposal) => [proposal.id, proposal]))
  return messages.flatMap((message) => {
    if (!message.proposalId) return [message]
    const proposal = byId.get(message.proposalId)
    return proposal ? [{ ...message, proposal }] : []
  })
}
