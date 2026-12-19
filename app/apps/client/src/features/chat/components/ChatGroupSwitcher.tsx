import { useTranslation } from 'react-i18next'

import { CountBadge } from '~/ui/badge'
import { Select } from '~/ui/select'
import type { ChatRoom } from '../types'

interface ChatGroupSwitcherProps {
  rooms: ChatRoom[]
  activeId: number
  onSelect: (roomId: number) => void
}

/**
 * The open group on a phone: tapped, the groups come up in a sheet, each with
 * what is unread. Beside it, what is unread in the others.
 */
export function ChatGroupSwitcher({
  rooms,
  activeId,
  onSelect,
}: ChatGroupSwitcherProps) {
  const { t } = useTranslation('chat')
  const options = rooms.map((room) => ({
    value: room.id,
    label: room.name,
    badge: (
      <CountBadge
        count={room.unread}
        label={t('rooms.unread', { count: room.unread })}
        testId="chat-room-unread"
      />
    ),
  }))
  const elsewhere = rooms
    .filter((room) => room.id !== activeId)
    .reduce((sum, room) => sum + room.unread, 0)
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <Select<number>
        value={activeId}
        onChange={onSelect}
        options={options}
        aria-label={t('rooms.label')}
        size="lg"
        className="min-w-0 flex-1"
        testId="chat-group-switcher"
      />
      <CountBadge
        count={elsewhere}
        label={t('rooms.unreadElsewhere', { count: elsewhere })}
        testId="chat-group-unread-elsewhere"
      />
    </div>
  )
}
