import {
  type ChatConversationVariant,
  ChatConversationView,
} from './ChatConversationView'
import { useChatIdentity } from '../hooks/useChatIdentity'
import { useChatMessages } from '../hooks/useChatMessages'
import { useMarkChatRead } from '../hooks/useMarkChatRead'
import { useSendChatMessage } from '../hooks/useSendChatMessage'

interface ChatConversationProps {
  roomId: number
  variant?: ChatConversationVariant
}

/** A room's messages and the line to write one. What is on screen counts as read. */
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
    />
  )
}
