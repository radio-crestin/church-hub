import { useState } from 'react'

import { ChatGroupSwitcher } from './ChatGroupSwitcher'
import { type ChatRoomAction, ChatRoomMenu } from './ChatRoomMenu'
import { ChatNotifyButton } from '../notify/components/ChatNotifyButton'
import { ChatNotifyModal } from '../notify/components/ChatNotifyModal'
import type { ChatRoom } from '../types'

interface ChatRoomBarProps {
  room: ChatRoom
  rooms: ChatRoom[]
  onSelect: (roomId: number) => void
  /** With chat.manage: a new group, and the open group's actions. */
  manage: {
    onNew: () => void
    onAction: (action: ChatRoomAction) => void
  } | null
}

/**
 * Over the conversation: the open group, then this device's notifications
 * and, for who manages the chat, the group's actions. On a tablet the group
 * is a switcher, and a new group and the notifications fold into the ⋯ menu;
 * a wider screen lists the groups beside it (ChatGroupList), and a phone has
 * all this in the page's top bar (ChatPhoneHeader).
 */
export function ChatRoomBar({
  room,
  rooms,
  onSelect,
  manage,
}: ChatRoomBarProps) {
  const [notifyOpen, setNotifyOpen] = useState(false)
  return (
    <div className="flex items-center gap-1 border-b border-line pb-3">
      <div className="flex min-w-0 flex-1 lg:hidden">
        <ChatGroupSwitcher
          rooms={rooms}
          activeId={room.id}
          onSelect={onSelect}
        />
      </div>
      <h2
        data-testid="chat-room-name"
        className="hidden h-8 min-w-0 flex-1 items-center truncate pl-1 text-base font-semibold text-fg lg:flex"
      >
        {room.name}
      </h2>
      <div className={manage ? 'hidden lg:flex' : 'flex'}>
        <ChatNotifyButton />
      </div>
      {manage && (
        <>
          <div className="hidden lg:flex">
            <ChatRoomMenu
              onAction={manage.onAction}
              canDelete={rooms.length > 1}
              testId="chat-room-menu"
            />
          </div>
          <div className="lg:hidden">
            <ChatRoomMenu
              onAction={manage.onAction}
              canDelete={rooms.length > 1}
              onNew={manage.onNew}
              onNotify={() => setNotifyOpen(true)}
              testId="chat-room-menu-compact"
            />
          </div>
        </>
      )}
      {notifyOpen && <ChatNotifyModal onClose={() => setNotifyOpen(false)} />}
    </div>
  )
}
