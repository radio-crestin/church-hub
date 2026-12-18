import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ChatComposer } from './ChatComposer'
import { ChatMessageList } from './ChatMessageList'
import type { RenderChatCard } from './ChatMessageRow'
import { ChatSendError } from '../service/sendChatMessage'
import type { ChatMessage } from '../types'

interface ChatConversationViewProps {
  messages: ChatMessage[]
  isMine: (message: ChatMessage) => boolean
  isError: boolean
  /** Sends a message; a ChatSendError says why not. */
  send: (text: string) => Promise<unknown>
  isSending: boolean
  renderCard?: RenderChatCard
}

/** The messages and the line to write one, for the team or a guest. */
export function ChatConversationView({
  messages,
  isMine,
  isError,
  send,
  isSending,
  renderCard,
}: ChatConversationViewProps) {
  const { t } = useTranslation('chat')
  const [error, setError] = useState<string | null>(null)

  /** Whether it was sent; why not is shown under the messages. */
  const sendText = async (text: string): Promise<boolean> => {
    setError(null)
    try {
      await send(text)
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
          renderCard={renderCard}
        />
      )}
      <div className="flex flex-col gap-3">
        {error && (
          <p role="alert" className="text-sm text-fg-label">
            {error}
          </p>
        )}
        <ChatComposer onSend={sendText} isSending={isSending} />
      </div>
    </div>
  )
}
