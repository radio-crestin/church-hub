import { MessagesSquare } from 'lucide-react'
import { Fragment, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { ChatDaySeparator } from './ChatDaySeparator'
import { ChatMessageRow, type RenderChatCard } from './ChatMessageRow'
import type { ChatMessage } from '../types'
import { continuesFrom } from '../utils/continuesFrom'
import { groupByDay } from '../utils/groupByDay'

interface ChatMessageListProps {
  messages: ChatMessage[]
  isMine: (message: ChatMessage) => boolean
  /** Scroll the newest message into view (a page that scrolls with the window). */
  followNewest?: boolean
  renderCard?: RenderChatCard
}

/**
 * The conversation, newest at the bottom. The column is reversed, so it
 * starts scrolled to the bottom and stays there as messages come in.
 */
export function ChatMessageList({
  messages,
  isMine,
  followNewest = false,
  renderCard,
}: ChatMessageListProps) {
  const { t } = useTranslation('chat')
  const endRef = useRef<HTMLLIElement>(null)
  const lastId = messages.at(-1)?.id
  useEffect(() => {
    if (followNewest && lastId !== undefined)
      endRef.current?.scrollIntoView({ block: 'end' })
  }, [followNewest, lastId])
  if (messages.length === 0) {
    return (
      <div
        data-testid="chat-empty"
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1 px-6 py-8 text-center"
      >
        <MessagesSquare
          className="mb-1 h-6 w-6 text-fg-hint"
          strokeWidth={1.5}
          aria-hidden
        />
        <p className="text-sm font-medium text-fg">{t('empty.title')}</p>
        <p className="max-w-xs text-sm text-fg-hint">{t('empty.hint')}</p>
      </div>
    )
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto">
      <ol aria-label={t('title')} className="flex flex-col gap-1 px-1 py-2">
        {groupByDay(messages).map(({ day, messages: ofDay }) => (
          <Fragment key={day}>
            <ChatDaySeparator day={day} />
            {ofDay.map((message, index) => (
              <ChatMessageRow
                key={message.id}
                message={message}
                isMine={isMine(message)}
                showSender={!continuesFrom(ofDay[index - 1], message)}
                renderCard={renderCard}
              />
            ))}
          </Fragment>
        ))}
        {/* On a phone the composer stays over the page's bottom: clear it. */}
        <li ref={endRef} aria-hidden className="max-lg:scroll-mb-40" />
      </ol>
    </div>
  )
}
