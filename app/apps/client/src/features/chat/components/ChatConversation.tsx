import { ProgramProposalChatCard } from '~/features/program-proposals'
import { ProposalChatCard } from '~/features/proposals'
import { ChatConversationView } from './ChatConversationView'
import { useChatIdentity } from '../hooks/useChatIdentity'
import { useChatMessages } from '../hooks/useChatMessages'
import { useMarkChatRead } from '../hooks/useMarkChatRead'
import { useSendChatMessage } from '../hooks/useSendChatMessage'
import type { ChatMessage } from '../types'

const proposalCard = (message: ChatMessage) =>
  (message.proposal && <ProposalChatCard proposal={message.proposal} />) ||
  (message.programProposal && (
    <ProgramProposalChatCard proposal={message.programProposal} />
  ))

interface ChatConversationProps {
  roomId: number
}

/**
 * A room's messages, proposals' cards among them, and the line to write one.
 * What is on screen counts as read.
 */
export function ChatConversation({ roomId }: ChatConversationProps) {
  const { data: messages = [], isError } = useChatMessages(roomId)
  const { isMine } = useChatIdentity()
  const send = useSendChatMessage(roomId)
  useMarkChatRead(roomId, messages)
  return (
    <ChatConversationView
      messages={messages}
      isMine={isMine}
      isError={isError}
      send={send.mutateAsync}
      isSending={send.isPending}
      renderCard={proposalCard}
    />
  )
}
