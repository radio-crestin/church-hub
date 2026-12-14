import { useTranslation } from 'react-i18next'

import type { ChatMessage } from '../types'

interface ChatMessageRowProps {
  message: ChatMessage
  isMine: boolean
}

/** One message: who sent it and when, then its text (plain, never HTML). */
export function ChatMessageRow({ message, isMine }: ChatMessageRowProps) {
  const { t, i18n } = useTranslation('chat')
  const sender = isMine ? t('you') : message.senderName || t('controlRoom')
  const time = new Intl.DateTimeFormat(i18n.language, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(message.createdAt)
  return (
    <li
      data-testid="chat-message"
      data-mine={isMine}
      className={`flex flex-col gap-1 ${isMine ? 'items-end' : 'items-start'}`}
    >
      <span className="text-xs text-fg-hint">
        <span className="font-medium text-fg-label">{sender}</span>
        <span className="tabular-nums"> · {time}</span>
      </span>
      <p
        className={`max-w-[85%] whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-sm text-fg-body ${
          isMine ? 'bg-selected' : 'bg-field'
        }`}
      >
        {message.text}
      </p>
    </li>
  )
}
