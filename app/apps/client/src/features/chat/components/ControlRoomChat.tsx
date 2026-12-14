import { ChevronDown, MessagesSquare } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ChatConversation } from './ChatConversation'
import { ChatUnreadPill } from './ChatUnreadPill'
import { useCanUseChat } from '../hooks/useCanUseChat'
import { useChatUnreadCount } from '../hooks/useChatUnreadCount'

const OPEN_KEY = 'church-hub:control-room-chat-open'

/**
 * Messages under the Control Room's queue: closed, a line with what is new;
 * open, the conversation. The device keeps the choice.
 */
export function ControlRoomChat() {
  const { t } = useTranslation('chat')
  const canUseChat = useCanUseChat()
  const unread = useChatUnreadCount()
  const [isOpen, setOpen] = useState(
    () => localStorage.getItem(OPEN_KEY) === '1',
  )
  if (!canUseChat) return null

  const toggle = () => {
    localStorage.setItem(OPEN_KEY, isOpen ? '0' : '1')
    setOpen(!isOpen)
  }

  return (
    <section
      data-testid="control-room-chat"
      className="mt-3 flex flex-col gap-3 border-t border-line pt-3 lg:shrink-0"
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={isOpen}
        data-testid="control-room-chat-toggle"
        className="flex h-8 items-center gap-2 rounded-lg px-1 text-sm font-medium text-fg hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus max-md:h-11"
      >
        <MessagesSquare size={16} strokeWidth={1.5} className="text-fg-label" />
        <span>{t('title')}</span>
        {!isOpen && unread > 0 && <ChatUnreadPill count={unread} />}
        <ChevronDown
          size={16}
          strokeWidth={1.5}
          className={`ml-auto text-fg-label ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      {isOpen && (
        <div className="h-72">
          <ChatConversation />
        </div>
      )}
    </section>
  )
}
