import type { ProposalRecord } from '~/features/proposals/types'
import type { ChatMessage } from '../types'

/** Each card with its proposal; null for one no longer kept. */
export function withProposals(
  messages: ChatMessage[],
  proposals: ProposalRecord[],
): ChatMessage[] {
  const byId = new Map(proposals.map((proposal) => [proposal.id, proposal]))
  return messages.map((message) =>
    message.proposalId
      ? { ...message, proposal: byId.get(message.proposalId) ?? null }
      : message,
  )
}
