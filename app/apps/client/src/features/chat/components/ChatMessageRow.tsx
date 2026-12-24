import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import type { ChatMessage } from '../types'

/** Draws a proposal's card; the team's chat has one, a guest's never. */
export type RenderChatCard = (message: ChatMessage) => ReactNode

interface ChatMessageRowProps {
  message: ChatMessage
  isMine: boolean
  /** Who and when; left out when it goes on from the same sender's message. */
  showSender: boolean
  renderCard?: RenderChatCard
}

/**
 * One message: who sent it and when, then its text (plain, never HTML), or
 * the card of the proposal it is.
 */
export function ChatMessageRow({
  message,
  isMine,
  showSender,
  renderCard,
}: ChatMessageRowProps) {
  const { t, i18n } = useTranslation('chat')
  // Nameless: the PC's own app, or (with the PC off) a member it hasn't listed.
  const nameless = message.senderId === null ? t('controlRoom') : t('member')
  const sender = isMine ? t('you') : message.senderName || nameless
  const time = new Intl.DateTimeFormat(i18n.language, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(message.createdAt)
  const guest = message.guest && !isMine ? ` · ${t('guest.badge')}` : ''
  return (
    <li
      data-testid="chat-message"
      data-mine={isMine}
      data-guest={message.guest}
      className={`flex flex-col gap-1 ${isMine ? 'items-end' : 'items-start'} ${
        showSender ? 'pt-2' : ''
      }`}
    >
      {showSender && (
        <span className="flex items-center gap-1.5 text-xs text-fg-hint">
          <span className="font-medium text-fg-label">{sender}</span>
          {message.guest && !isMine && (
            <span
              data-testid="chat-guest-badge"
              className="rounded border border-line px-1 leading-4 text-fg-label"
            >
              {t('guest.badge')}
            </span>
          )}
          <span className="tabular-nums">· {time}</span>
        </span>
      )}
      {message.proposalId && renderCard ? (
        renderCard(message)
      ) : (
        <p
          data-tooltip={time}
          className={`max-w-[85%] whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-sm text-fg-body ${
            isMine ? 'bg-selected' : 'bg-field'
          }`}
        >
          {message.text}
        </p>
      )}
      {message.pending && (
        <span
          data-testid="chat-message-pending"
          className="text-xs text-fg-hint"
        >
          {t('cloud.pending')}
        </span>
      )}
      {!showSender && (
        <span className="sr-only">{`${sender}${guest}, ${time}`}</span>
      )}
    </li>
  )
}
