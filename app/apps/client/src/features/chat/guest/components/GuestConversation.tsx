import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { GuestNotice } from './GuestNotice'
import { ChatConversationView } from '../../components/ChatConversationView'
import type { ChatMessage } from '../../types'
import { useGuestChat } from '../hooks/useGuestChat'
import { useGuestUnreadTitle } from '../hooks/useGuestUnreadTitle'
import type { GuestChatServer } from '../service/guestChatApi'

interface GuestConversationProps {
  server: GuestChatServer
  roomName: string
  name: string
  onChangeName: () => void
}

/** The room as a guest sees it: its messages, live, and the line to write. */
export function GuestConversation({
  server,
  roomName,
  name,
  onChangeName,
}: GuestConversationProps) {
  const { t } = useTranslation('chat')
  const chat = useGuestChat(server, name)
  const isMine = useCallback(
    (message: ChatMessage) => message.guest && message.senderName === name,
    [name],
  )
  useGuestUnreadTitle(chat.messages, isMine, roomName)
  if (chat.refused) return <GuestNotice kind="refused" />
  return (
    <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col gap-3 p-3">
      <header className="flex items-center gap-3 border-b border-line pb-3">
        <h1
          data-testid="chat-guest-room"
          className="min-w-0 flex-1 truncate text-base font-semibold text-fg"
        >
          {roomName}
        </h1>
        <span className="truncate text-sm text-fg-hint">
          {t('guest.writingAs', { name })}
        </span>
        <button
          type="button"
          onClick={onChangeName}
          className="shrink-0 rounded text-sm text-fg-label underline underline-offset-2 hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-focus max-md:min-h-11"
        >
          {t('guest.changeName')}
        </button>
      </header>
      <ChatConversationView
        messages={chat.messages}
        isMine={isMine}
        isError={chat.isError}
        send={chat.send}
        isSending={chat.isSending}
      />
    </div>
  )
}
