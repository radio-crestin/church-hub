import { useTranslation } from 'react-i18next'

import { Select } from '~/ui/select'
import type { ChatRoom } from '../types'

interface ChatRoomSelectProps {
  rooms: ChatRoom[]
  currentId: number
  onSelect: (roomId: number) => void
}

/** The rooms as a compact list to pick from (a phone, the control room's panel). */
export function ChatRoomSelect({
  rooms,
  currentId,
  onSelect,
}: ChatRoomSelectProps) {
  const { t } = useTranslation('chat')
  const options = rooms.map((room) => ({
    value: room.id,
    label:
      room.unread > 0
        ? t('rooms.withUnread', { name: room.name, count: room.unread })
        : room.name,
  }))
  return (
    <div className="min-w-0 flex-1">
      <Select
        value={currentId}
        options={options}
        onChange={onSelect}
        aria-label={t('rooms.select')}
        testId="chat-room-select"
      />
    </div>
  )
}
