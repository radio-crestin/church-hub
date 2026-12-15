import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useRoomHasUnread } from '../hooks/useChatUnreadCount'
import type { ChatRoom } from '../types'

interface ChatRoomListProps {
  rooms: ChatRoom[]
  currentId: number | undefined
  onSelect: (roomId: number) => void
  /** Offered with chat.manage. */
  onNew?: () => void
}

/** The rooms beside the conversation, on a wide screen; a dot marks what is new. */
export function ChatRoomList({
  rooms,
  currentId,
  onSelect,
  onNew,
}: ChatRoomListProps) {
  const { t } = useTranslation('chat')
  const hasUnread = useRoomHasUnread()
  return (
    <nav
      aria-label={t('rooms.label')}
      data-testid="chat-room-list"
      className="flex min-h-0 flex-col gap-2 border-r border-line pr-3"
    >
      <ul className="flex min-h-0 flex-col gap-0.5 overflow-y-auto">
        {rooms.map((room) => {
          const current = room.id === currentId
          const unread = !current && hasUnread(room)
          return (
            <li key={room.id}>
              <button
                type="button"
                onClick={() => onSelect(room.id)}
                aria-current={current ? 'true' : undefined}
                data-testid="chat-room"
                data-room-name={room.name}
                className={`flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                  current
                    ? 'bg-selected font-medium text-fg'
                    : 'text-fg-label hover:bg-hover hover:text-fg'
                }`}
              >
                <span className="min-w-0 flex-1 truncate">{room.name}</span>
                {unread && (
                  <span
                    data-testid="chat-room-unread"
                    className="h-2 w-2 shrink-0 rounded-full bg-primary"
                  >
                    <span className="sr-only">{t('rooms.unread')}</span>
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
      {onNew && (
        <Button
          variant="ghost"
          size="sm"
          onClick={onNew}
          data-testid="chat-room-new"
          className="justify-start"
        >
          <Plus size={16} strokeWidth={1.5} />
          {t('rooms.new')}
        </Button>
      )}
    </nav>
  )
}
