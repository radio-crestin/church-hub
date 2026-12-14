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

/** Where the composer sits: in its panel, or kept above a phone's tab bar. */
const COMPOSER_CLASS = {
  panel: 'flex flex-col gap-3',
  page: 'flex flex-col gap-3 max-lg:sticky max-lg:bottom-0 max-lg:-mx-3 max-lg:-mb-3 max-lg:rounded-b-xl max-lg:border-t max-lg:border-line max-lg:bg-panel max-lg:p-3',
}

interface ChatConversationProps {
  /**
   * `page`: the Messages page, which scrolls with the window on a phone:
   * it follows the newest message and keeps the composer in view.
   */
  variant?: keyof typeof COMPOSER_CLASS
}

/**
 * The messages and the line to write one, with quick replies for whoever
 * runs the projection. What is on screen counts as read.
 */
export function ChatConversation({ variant = 'panel' }: ChatConversationProps) {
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
        <ChatMessageList
          messages={messages}
          isMine={isMine}
          followNewest={variant === 'page'}
        />
      )}
      <div className={COMPOSER_CLASS[variant]}>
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
    </div>
  )
}
