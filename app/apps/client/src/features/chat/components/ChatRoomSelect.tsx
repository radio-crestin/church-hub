import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { NativeSelect } from '~/ui/select'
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
  const id = useId()
  const options = rooms.map((room) => ({
    value: String(room.id),
    label:
      room.unread > 0
        ? t('rooms.withUnread', { name: room.name, count: room.unread })
        : room.name,
  }))
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className="sr-only">
        {t('rooms.select')}
      </label>
      <NativeSelect
        id={id}
        value={String(currentId)}
        options={options}
        onChange={(value) => onSelect(Number(value))}
        testId="chat-room-select"
      />
    </div>
  )
}
