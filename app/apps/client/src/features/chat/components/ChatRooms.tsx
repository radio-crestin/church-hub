import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
import { ChatConversation } from './ChatConversation'
import { ChatGroupList } from './ChatGroupList'
import { ChatRoomBar } from './ChatRoomBar'
import { type ChatRoomDialog, ChatRoomDialogs } from './ChatRoomDialogs'
import { useCanManageChat } from '../hooks/useCanManageChat'
import { useCurrentChatRoom } from '../hooks/useCurrentChatRoom'

/** The Messages page's content: the groups, and the open one's conversation. */
export function ChatRooms() {
  const { t } = useTranslation('chat')
  const { rooms, room, isError, selectRoom } = useCurrentChatRoom()
  const canManage = useCanManageChat()
  const isPhone = useIsPhone()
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
    <div className="flex h-full min-h-0">
      <div className="hidden lg:flex">
        <ChatGroupList
          rooms={rooms}
          activeId={room.id}
          onSelect={selectRoom}
          onNew={manage?.onNew ?? null}
        />
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 lg:pl-4">
        {/* On a phone the page's top bar holds it (ChatPhoneHeader). */}
        {!isPhone && (
          <ChatRoomBar
            room={room}
            rooms={rooms}
            onSelect={selectRoom}
            manage={manage}
          />
        )}
        <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col">
          <ChatConversation key={room.id} roomId={room.id} />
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
