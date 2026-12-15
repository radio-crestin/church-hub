import { ProposalChatCard } from '~/features/proposals'
import {
  type ChatConversationVariant,
  ChatConversationView,
} from './ChatConversationView'
import { useChatIdentity } from '../hooks/useChatIdentity'
import { useChatMessages } from '../hooks/useChatMessages'
import { useMarkChatRead } from '../hooks/useMarkChatRead'
import { useSendChatMessage } from '../hooks/useSendChatMessage'
import type { ChatMessage } from '../types'

const proposalCard = (message: ChatMessage) =>
  message.proposalId && (
    <ProposalChatCard
      proposalId={message.proposalId}
      proposal={message.proposal ?? null}
      title={message.text}
    />
  )

interface ChatConversationProps {
  roomId: number
  variant?: ChatConversationVariant
}

/**
 * A room's messages, proposals' cards among them, and the line to write one.
 * What is on screen counts as read.
 */
export function ChatConversation({ roomId, variant }: ChatConversationProps) {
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
      variant={variant}
      renderCard={proposalCard}
    />
  )
}
