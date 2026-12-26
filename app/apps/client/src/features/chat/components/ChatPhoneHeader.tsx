import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PageHeader } from '~/ui/page'
import { ChatGroupSwitcher } from './ChatGroupSwitcher'
import { type ChatRoomDialog, ChatRoomDialogs } from './ChatRoomDialogs'
import { ChatRoomMenu } from './ChatRoomMenu'
import { useCanManageChat } from '../hooks/useCanManageChat'
import { useCurrentChatRoom } from '../hooks/useCurrentChatRoom'
import { ChatNotifyButton } from '../notify/components/ChatNotifyButton'
import { ChatNotifyModal } from '../notify/components/ChatNotifyModal'

/**
 * Messages' top bar on a phone, in place of the bar over the conversation
 * (ChatRoomBar): the open group is its title, tapped to choose another; the
 * group's actions, a new group and the notifications are under ⋯.
 */
export function ChatPhoneHeader({ share }: { share: ReactNode }) {
  const { t } = useTranslation('chat')
  const { rooms, room, selectRoom } = useCurrentChatRoom()
  const canManage = useCanManageChat()
  const [dialog, setDialog] = useState<ChatRoomDialog | null>(null)
  const [notifyOpen, setNotifyOpen] = useState(false)

  if (!room) return <PageHeader title={t('title')} actions={share} />
  return (
    <>
      <PageHeader
        title={
          <ChatGroupSwitcher
            rooms={rooms}
            activeId={room.id}
            onSelect={selectRoom}
            asTitle
          />
        }
        meta={t('title')}
        actions={
          <>
            {share}
            {canManage ? (
              <ChatRoomMenu
                onAction={setDialog}
                canDelete={rooms.length > 1}
                onNew={() => setDialog('new')}
                onNotify={() => setNotifyOpen(true)}
                testId="chat-room-menu-compact"
              />
            ) : (
              <ChatNotifyButton />
            )}
          </>
        }
      />
      {dialog && (
        <ChatRoomDialogs
          dialog={dialog}
          room={room}
          onClose={() => setDialog(null)}
        />
      )}
      {notifyOpen && <ChatNotifyModal onClose={() => setNotifyOpen(false)} />}
    </>
  )
}
