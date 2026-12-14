import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { ChatComposer } from './ChatComposer'
import { ChatMessageList } from './ChatMessageList'
import { ChatQuickReplies } from './ChatQuickReplies'
import { useChatIdentity } from '../hooks/useChatIdentity'
import { useChatMessages } from '../hooks/useChatMessages'
import { useMarkChatRead } from '../hooks/useMarkChatRead'
import { useSendChatMessage } from '../hooks/useSendChatMessage'
import { ChatSendError } from '../service/sendChatMessage'

/**
 * The messages and the line to write one, with quick replies for whoever
 * runs the projection. What is on screen counts as read.
 */
export function ChatConversation() {
  const { t } = useTranslation('chat')
  const { hasPermission } = usePermissions()
  const { data: messages = [], isError } = useChatMessages()
  const { isMine } = useChatIdentity()
  const send = useSendChatMessage()
  const [error, setError] = useState<string | null>(null)
  useMarkChatRead(messages)

  /** Whether it was sent; why not is shown under the messages. */
  const sendText = async (text: string): Promise<boolean> => {
    setError(null)
    try {
      await send.mutateAsync(text)
      return true
    } catch (caught) {
      const reason = caught instanceof ChatSendError ? caught.reason : 'failed'
      setError(t(`errors.${reason}`))
      return false
    }
  }

  return (
    <div
      data-testid="chat-conversation"
      className="flex h-full min-h-0 flex-col gap-3"
    >
      {isError ? (
        <p className="flex-1 py-8 text-center text-sm text-fg-hint">
          {t('errors.load')}
        </p>
      ) : (
        <ChatMessageList messages={messages} isMine={isMine} />
      )}
      {error && (
        <p role="alert" className="text-sm text-fg-label">
          {error}
        </p>
      )}
      {hasPermission('control_room.control') && (
        <ChatQuickReplies
          onReply={(text) => void sendText(text)}
          disabled={send.isPending}
        />
      )}
      <ChatComposer onSend={sendText} isSending={send.isPending} />
    </div>
  )
}
