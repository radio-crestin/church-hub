import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ChatConversation } from './ChatConversation'
import { ChatRoomBar } from './ChatRoomBar'
import { type ChatRoomDialog, ChatRoomDialogs } from './ChatRoomDialogs'
import { ChatRoomList } from './ChatRoomList'
import { useCanManageChat } from '../hooks/useCanManageChat'
import { useCurrentChatRoom } from '../hooks/useCurrentChatRoom'

/** The Messages page's content: the rooms, and the open one's conversation. */
export function ChatRooms() {
  const { t } = useTranslation('chat')
  const { rooms, room, isError, selectRoom } = useCurrentChatRoom()
  const canManage = useCanManageChat()
  const [dialog, setDialog] = useState<ChatRoomDialog | null>(null)

  if (!room) {
    return isError ? (
      <p className="py-8 text-center text-sm text-fg-hint">
        {t('errors.load')}
      </p>
    ) : null
  }
  const manage = canManage
    ? { onNew: () => setDialog('new'), onAction: setDialog }
    : null

  return (
    <div className="flex h-full min-h-0 gap-4">
      <div className="hidden w-52 shrink-0 lg:flex lg:flex-col">
        <ChatRoomList
          rooms={rooms}
          currentId={room.id}
          onSelect={selectRoom}
          onNew={manage?.onNew}
        />
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        <ChatRoomBar
          room={room}
          rooms={rooms}
          onSelect={selectRoom}
          manage={manage}
        />
        <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col">
          <ChatConversation key={room.id} roomId={room.id} variant="page" />
        </div>
      </div>
      {dialog && (
        <ChatRoomDialogs
          dialog={dialog}
          room={room}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}
