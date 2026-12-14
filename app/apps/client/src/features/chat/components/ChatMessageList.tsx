import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import { ChatDaySeparator } from './ChatDaySeparator'
import { ChatMessageRow } from './ChatMessageRow'
import type { ChatMessage } from '../types'
import { groupByDay } from '../utils/groupByDay'

interface ChatMessageListProps {
  messages: ChatMessage[]
  isMine: (message: ChatMessage) => boolean
}

/**
 * The conversation, newest at the bottom. The column is reversed, so it
 * starts scrolled to the bottom and stays there as messages come in.
 */
export function ChatMessageList({ messages, isMine }: ChatMessageListProps) {
  const { t } = useTranslation('chat')
  if (messages.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1 px-6 py-8 text-center">
        <p className="text-sm font-medium text-fg">{t('empty.title')}</p>
        <p className="text-sm text-fg-hint">{t('empty.hint')}</p>
      </div>
    )
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto">
      <ol aria-label={t('title')} className="flex flex-col gap-3 px-1 py-2">
        {groupByDay(messages).map(({ day, messages: ofDay }) => (
          <Fragment key={day}>
            <ChatDaySeparator day={day} />
            {ofDay.map((message) => (
              <ChatMessageRow
                key={message.id}
                message={message}
                isMine={isMine(message)}
              />
            ))}
          </Fragment>
        ))}
      </ol>
    </div>
  )
}
