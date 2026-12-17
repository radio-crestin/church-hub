import type { ChatMessage } from './types'
import { upsertChatMessage } from './upsertChatMessage'
import { getRawDatabase } from '../../db'

interface ProposalCardInput {
  id: string
  title: string
  proposedBy: { userId: number; name: string }
}

/**
 * A new proposal's card in the first room (General), from its proposer:
 * unread to the others and told of like any message. Null without a room.
 */
export function upsertProposalCard(
  proposal: ProposalCardInput,
): ChatMessage | null {
  const first = getRawDatabase()
    .query<{ id: number | null }, []>('SELECT MIN(id) AS id FROM chat_rooms')
    .get()
  if (first?.id == null) return null
  return upsertChatMessage({
    roomId: first.id,
    senderId: proposal.proposedBy.userId,
    senderName: proposal.proposedBy.name,
    guest: false,
    text: proposal.title,
    proposalId: proposal.id,
  })
}
