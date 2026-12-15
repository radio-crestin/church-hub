import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { type ChatRoomAction, ChatRoomMenu } from './ChatRoomMenu'
import { ChatRoomSelect } from './ChatRoomSelect'
import { ChatNotifyButton } from '../notify/components/ChatNotifyButton'
import type { ChatRoom } from '../types'

interface ChatRoomBarProps {
  room: ChatRoom
  rooms: ChatRoom[]
  onSelect: (roomId: number) => void
  /** With chat.manage: a new room, and the open room's actions. */
  manage: {
    onNew: () => void
    onAction: (action: ChatRoomAction) => void
  } | null
}

/**
 * Over the conversation: the open room's name on a wide screen (the list
 * beside it switches), a list to switch on a phone; the room's actions.
 */
export function ChatRoomBar({
  room,
  rooms,
  onSelect,
  manage,
}: ChatRoomBarProps) {
  const { t } = useTranslation('chat')
  return (
    <div className="flex items-center gap-2 border-b border-line pb-3">
      <h2
        data-testid="chat-room-title"
        className="min-w-0 flex-1 truncate text-sm font-semibold text-fg max-lg:hidden"
      >
        {room.name}
      </h2>
      <div className="flex min-w-0 flex-1 lg:hidden">
        <ChatRoomSelect rooms={rooms} currentId={room.id} onSelect={onSelect} />
      </div>
      <ChatNotifyButton />
      {manage && (
        <>
          <button
            type="button"
            onClick={manage.onNew}
            aria-label={t('rooms.new')}
            title={t('rooms.new')}
            data-testid="chat-room-new-compact"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-focus lg:hidden"
          >
            <Plus size={18} strokeWidth={1.5} />
          </button>
          <ChatRoomMenu
            onAction={manage.onAction}
            canDelete={rooms.length > 1}
          />
        </>
      )}
    </div>
  )
}
