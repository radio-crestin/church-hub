import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CountBadge } from '~/ui/badge'
import { SegmentedTabs } from '~/ui/tabs'
import { type ChatRoomAction, ChatRoomMenu } from './ChatRoomMenu'
import { ChatNotifyButton } from '../notify/components/ChatNotifyButton'
import { ChatNotifyModal } from '../notify/components/ChatNotifyModal'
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

const ICON_BUTTON =
  'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-focus'

/**
 * Over the conversation: the rooms as tabs, each with what is unread (they
 * scroll sideways when they don't fit, the open one in view), then this
 * device's notifications and, for who manages the chat, a new room and the
 * open room's actions. On a phone those three fold into the ⋯ menu, so the
 * rooms keep the width.
 */
export function ChatRoomBar({
  room,
  rooms,
  onSelect,
  manage,
}: ChatRoomBarProps) {
  const { t } = useTranslation('chat')
  const [notifyOpen, setNotifyOpen] = useState(false)
  const tabs = rooms.map((each) => ({
    id: String(each.id),
    title: each.name,
    badge: (
      <CountBadge
        count={each.unread}
        label={t('rooms.unread', { count: each.unread })}
        testId="chat-room-unread"
      />
    ),
  }))
  return (
    <div className="flex items-center gap-1 border-b border-line pb-3">
      <div className="min-w-0 flex-1">
        <SegmentedTabs
          tabs={tabs}
          activeId={String(room.id)}
          onChange={(id) => onSelect(Number(id))}
          testIdPrefix="chat-room-tab"
          label={t('rooms.label')}
          fit
        />
      </div>
      <div
        className={`items-center gap-1 ${manage ? 'hidden lg:flex' : 'flex'}`}
      >
        <ChatNotifyButton />
        {manage && (
          <>
            <button
              type="button"
              onClick={manage.onNew}
              aria-label={t('rooms.new')}
              title={t('rooms.new')}
              data-testid="chat-room-new"
              className={ICON_BUTTON}
            >
              <Plus size={16} strokeWidth={1.5} />
            </button>
            <ChatRoomMenu
              onAction={manage.onAction}
              canDelete={rooms.length > 1}
              testId="chat-room-menu"
            />
          </>
        )}
      </div>
      {manage && (
        <div className="lg:hidden">
          <ChatRoomMenu
            onAction={manage.onAction}
            canDelete={rooms.length > 1}
            onNew={manage.onNew}
            onNotify={() => setNotifyOpen(true)}
            testId="chat-room-menu-compact"
          />
        </div>
      )}
      {notifyOpen && <ChatNotifyModal onClose={() => setNotifyOpen(false)} />}
    </div>
  )
}
